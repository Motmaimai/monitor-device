const mongoose = require('mongoose');
const axios = require('axios');

const Model = mongoose.model('Device');

const agentBaseUrl = (device) => {
  const network = (device.networkInterfaces || []).find((x) => x.default);
  if (!network || !network.ip4) return null;
  const agentPort = process.env.PORT_AGENT || 54321;
  return `http://${network.ip4}:${agentPort}`;
};

const findDevice = async (id) => Model.findOne({ _id: id, removed: false });

/**
 * Starts a streaming command on the device's agent and returns a correlation id.
 * The browser then opens the SSE stream below with that commandId.
 * Privileged: gated by hasPermission('update') at the route, and audited by the global
 * audit logger (method/path/body/user). The command protocol stays backward compatible:
 * the old synchronous POST /device/exec-cmd/:id still works via execCmd.js.
 */
const start = async (req, res) => {
  const { cmd, cwd, timeout } = req.body || {};
  const device = await findDevice(req.params.id);
  if (!device) {
    return res.status(404).json({ success: false, result: null, message: 'Device not found' });
  }
  const base = agentBaseUrl(device);
  if (!base) {
    return res
      .status(409)
      .json({ success: false, result: null, message: 'Device has no reachable network address' });
  }
  try {
    const response = await axios.post(`${base}/hook/cmd/start`, { cmd, cwd, timeout }, { timeout: 10_000 });
    const commandId = response.data?.result?.commandId;
    req.auditContext = { action: 'device.command-start', category: 'security', resource: { type: 'Device', id: String(device._id), label: device.osInfo?.hostname }, summary: 'Agent accepted a remote command', metadata: { commandId, evidence: 'Agent start acknowledgement only; command text and output omitted' } };
    return res.status(200).json({
      success: true,
      result: { commandId, deviceId: String(device._id), state: 'running' },
      message: 'Command started',
    });
  } catch (error) {
    const status = error.response?.status === 400 ? 400 : 502;
    return res.status(status).json({
      success: false,
      result: null,
      message: error.response?.data?.message || error.message,
      error: error.response?.data?.error || 'AGENT_UNREACHABLE',
    });
  }
};

/**
 * Server-Sent Events relay: reads the agent's NDJSON command stream and forwards each
 * output chunk and the terminal event to the browser. The browser authenticates with the
 * normal admin token header (consumed via fetch, which EventSource cannot send).
 */
const stream = async (req, res) => {
  const { commandId, fromSeq } = req.query;
  if (!commandId) {
    return res.status(400).json({ success: false, result: null, message: 'commandId is required' });
  }
  const device = await findDevice(req.params.id);
  if (!device) {
    return res.status(404).json({ success: false, result: null, message: 'Device not found' });
  }
  const base = agentBaseUrl(device);
  if (!base) {
    return res.status(409).json({ success: false, result: null, message: 'Device has no reachable network address' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  const sse = (obj) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(obj)}\n\n`);
  };
  // Idle keep-alive so proxies do not drop a long-running, quiet command.
  const ping = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 15_000);

  let agentReq;
  let closed = false;
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    try {
      agentReq?.destroy?.();
    } catch {
      /* ignore */
    }
    if (!res.writableEnded) res.end();
  };

  req.on('close', cleanup);

  try {
    const agentResponse = await axios.get(
      `${base}/hook/cmd/stream/${encodeURIComponent(commandId)}`,
      { params: { fromSeq: Number(fromSeq) || 0 }, responseType: 'stream', timeout: 0 }
    );
    agentReq = agentResponse.data;

    let buffer = '';
    agentReq.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let idx;
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        try {
          sse(JSON.parse(line));
        } catch {
          /* skip a partial/invalid line */
        }
      }
    });
    agentReq.on('end', () => {
      if (buffer.trim()) {
        try {
          sse(JSON.parse(buffer.trim()));
        } catch {
          /* ignore */
        }
      }
      sse({ type: 'closed' });
      cleanup();
    });
    agentReq.on('error', (err) => {
      sse({ type: 'end', state: 'failed', error: err.message });
      cleanup();
    });
  } catch (error) {
    sse({ type: 'end', state: 'failed', error: error.message });
    cleanup();
  }
};

/** Cancels a running command on the agent. */
const cancel = async (req, res) => {
  const { commandId } = req.body || {};
  if (!commandId) {
    return res.status(400).json({ success: false, result: null, message: 'commandId is required' });
  }
  const device = await findDevice(req.params.id);
  if (!device) {
    return res.status(404).json({ success: false, result: null, message: 'Device not found' });
  }
  const base = agentBaseUrl(device);
  if (!base) {
    return res.status(409).json({ success: false, result: null, message: 'Device has no reachable network address' });
  }
  try {
    const response = await axios.post(`${base}/hook/cmd/cancel/${encodeURIComponent(commandId)}`, {}, { timeout: 10_000 });
    return res.status(200).json({ success: true, result: response.data?.result || null, message: 'Cancel requested' });
  } catch (error) {
    return res.status(502).json({
      success: false,
      result: null,
      message: error.response?.data?.message || error.message,
      error: 'AGENT_UNREACHABLE',
    });
  }
};

module.exports = { start, stream, cancel };
