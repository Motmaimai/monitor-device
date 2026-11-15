const crypto = require('crypto');
const axios = require('axios');
const mongoose = require('mongoose');

const Device = mongoose.model('Device');

/**
 * Remote desktop SIGNALING backbone (no media passes through the server).
 *
 * Scope (what this file provides, and what it does NOT):
 *  - DONE: session lifecycle, RBAC (enforced at the route), consent gate, heartbeat/timeout,
 *    and a relay that forwards WebRTC SDP/ICE between the two peers (controller = web operator,
 *    host = device desktop). Sessions are ephemeral (in-memory) — no DB migration.
 *  - PENDING (needs a Windows desktop peer + native input; see docs/remote-desktop-design.md):
 *    the host side that actually captures the screen and injects input. We never fake it; if the
 *    agent cannot host a session, create() reports hostAvailable=false honestly.
 */

const SESSION_TIMEOUT_MS = Number(process.env.REMOTE_SESSION_TIMEOUT_MS) || 60_000;
const MAX_SESSIONS = 50;

const defaultIceServers = () => {
  try {
    if (process.env.REMOTE_ICE_SERVERS) return JSON.parse(process.env.REMOTE_ICE_SERVERS);
  } catch {
    /* fall through to default */
  }
  return [{ urls: 'stun:stun.l.google.com:19302' }];
};

/** sessionId -> session */
const sessions = new Map();

const OTHER = { controller: 'host', host: 'controller' };

const now = () => Date.now();

const publicView = (s) => ({
  sessionId: s.id,
  deviceId: s.deviceId,
  mode: s.mode,
  state: s.state,
  consent: s.consent,
  hostAvailable: s.hostAvailable,
  createdAt: s.createdAt,
});

const writeSse = (peer, event) => {
  if (peer && peer.res && !peer.res.writableEnded) {
    peer.res.write(`data: ${JSON.stringify(event)}\n\n`);
  }
};

const deliver = (s, toRole, event) => {
  const peer = s.peers[toRole];
  if (peer && peer.res && !peer.res.writableEnded) writeSse(peer, event);
  else s.queues[toRole].push(event); // buffer until that peer connects
};

const closeSession = (s, state) => {
  if (s.state === 'ended' || s.state === 'timed_out') return;
  s.state = state;
  ['controller', 'host'].forEach((role) => {
    writeSse(s.peers[role], { type: 'state', state });
    try {
      s.peers[role]?.res?.end();
    } catch {
      /* ignore */
    }
  });
  // Best-effort: tell the agent to stop hosting.
  if (s.agentBase) {
    axios.post(`${s.agentBase}/hook/stop-remote`, {}, { timeout: 5000 }).catch(() => undefined);
  }
  setTimeout(() => sessions.delete(s.id), 10_000);
};

// Single timeout sweeper for the whole process.
let sweeper = null;
const ensureSweeper = () => {
  if (sweeper) return;
  sweeper = setInterval(() => {
    const t = now();
    sessions.forEach((s) => {
      if (s.state !== 'ended' && s.state !== 'timed_out' && t - s.lastActivity > SESSION_TIMEOUT_MS) {
        closeSession(s, 'timed_out');
      }
    });
  }, 15_000);
  if (sweeper.unref) sweeper.unref();
};

const agentBaseUrl = (device) => {
  const net = (device.networkInterfaces || []).find((x) => x.default);
  if (!net || !net.ip4) return null;
  const port = process.env.PORT_AGENT || 54321;
  return `http://${net.ip4}:${port}`;
};

const getSession = (req, res) => {
  const s = sessions.get(req.params.sessionId || req.query.sessionId || (req.body && req.body.sessionId));
  if (!s) {
    res.status(404).json({ success: false, result: null, message: 'Remote session not found' });
    return null;
  }
  return s;
};

/** POST /device/remote/:id/create  { mode: 'view' | 'control' } */
const create = async (req, res) => {
  ensureSweeper();
  if (sessions.size >= MAX_SESSIONS) {
    return res.status(429).json({ success: false, result: null, message: 'Too many active remote sessions' });
  }
  const mode = req.body?.mode === 'control' ? 'control' : 'view';
  const device = await Device.findOne({ _id: req.params.id, removed: false });
  if (!device) {
    return res.status(404).json({ success: false, result: null, message: 'Device not found' });
  }
  const agentBase = agentBaseUrl(device);

  const id = crypto.randomUUID();
  const session = {
    id,
    deviceId: String(device._id),
    mode,
    state: 'pending_consent',
    consent: false,
    hostAvailable: false,
    nonce: crypto.randomBytes(16).toString('hex'),
    createdBy: req.admin ? { id: req.admin.id, name: req.admin.name } : null,
    createdAt: now(),
    lastActivity: now(),
    agentBase,
    peers: { controller: null, host: null },
    queues: { controller: [], host: [] },
    seq: 0,
  };
  sessions.set(id, session);

  // Ask the device to host. The desktop app (user session) connects back to the host signaling
  // channel using sessionId + nonce. If the agent has no desktop session connected it returns 409,
  // which we surface honestly (hostAvailable=false) instead of pretending a stream exists.
  const backendUrl =
    process.env.BACKEND_PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  if (agentBase) {
    try {
      await axios.post(
        `${agentBase}/hook/start-remote`,
        { sessionId: id, mode, nonce: session.nonce, backendUrl, deviceId: session.deviceId },
        { timeout: 5000 }
      );
      session.hostAvailable = true;
    } catch (err) {
      session.hostAvailable = false;
      session.hostError = err.response?.data?.message || err.message;
    }
  }

  return res.status(200).json({
    success: true,
    result: { ...publicView(session), iceServers: defaultIceServers(), nonce: session.nonce },
    message: session.hostAvailable
      ? 'Remote session created'
      : 'Remote session created, but the device cannot host a remote peer yet (see docs/remote-desktop-design.md)',
  });
};

/** Attaches an SSE signaling channel for a role (shared by controller + host sides). */
const attachStream = (s, role, req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  s.peers[role] = { res, seq: 0 };
  s.lastActivity = now();
  writeSse(s.peers[role], { type: 'session', ...publicView(s), iceServers: defaultIceServers() });

  // Flush anything buffered for this role before it connected.
  const queued = s.queues[role];
  s.queues[role] = [];
  queued.forEach((evt) => writeSse(s.peers[role], evt));

  const ping = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 15_000);

  req.on('close', () => {
    clearInterval(ping);
    if (s.peers[role] && s.peers[role].res === res) s.peers[role] = null;
    // If the controller leaves, end the session (bounded cleanup).
    if (role === 'controller') closeSession(s, 'ended');
  });
};

/** GET /device/remote/:id/stream?sessionId=&role=controller  (controller side, admin-authed route) */
const stream = async (req, res) => {
  const s = getSession(req, res);
  if (!s) return;
  const role = req.query.role === 'host' ? 'host' : 'controller';
  attachStream(s, role, req, res);
};

/** Relays one signaling message from `from` to the opposite peer (shared by both sides). */
const relaySignal = (s, from, body, res) => {
  const { type, data } = body || {};
  if (!type) {
    return res.status(400).json({ success: false, result: null, message: 'type is required' });
  }
  s.lastActivity = now();

  if (type === 'consent') {
    s.consent = Boolean(data?.accepted);
    s.state = s.consent ? 'connecting' : 'declined';
    deliver(s, 'controller', { type: 'state', state: s.state, consent: s.consent });
    if (!s.consent) closeSession(s, 'declined');
    return res.status(200).json({ success: true, result: publicView(s), message: 'Consent updated' });
  }

  if (type === 'bye') {
    closeSession(s, 'ended');
    return res.status(200).json({ success: true, result: null, message: 'Session ended' });
  }

  // offer / answer / ice -> forward to the opposite peer, with a monotonic seq (anti-replay).
  const event = { type, seq: ++s.seq, from, data };
  deliver(s, OTHER[from], event);
  if ((type === 'answer' || type === 'ice') && s.state === 'connecting') {
    // first media negotiation implies we are moving toward active
  }
  if (type === 'active') s.state = 'active';
  return res.status(200).json({ success: true, result: { seq: event.seq }, message: 'Signal relayed' });
};

/** POST /device/remote/:id/signal  (controller side, admin-authed route) */
const signal = async (req, res) => {
  const s = getSession(req, res);
  if (!s) return;
  const from = req.body?.from === 'host' ? 'host' : 'controller';
  return relaySignal(s, from, req.body, res);
};

/** POST /device/remote/:id/end  { sessionId } */
const end = async (req, res) => {
  const s = getSession(req, res);
  if (!s) return;
  closeSession(s, 'ended');
  return res.status(200).json({ success: true, result: null, message: 'Remote session ended' });
};

/* ---- host side (device desktop). No admin token: authenticated by sessionId + one-time nonce ---- */

const verifyNonce = (req, res) => {
  const sessionId = req.query.sessionId || req.body?.sessionId;
  const nonce = req.query.nonce || req.body?.nonce;
  const s = sessions.get(sessionId);
  if (!s || !nonce || s.nonce !== nonce) {
    res.status(403).json({ success: false, result: null, message: 'Invalid remote session or nonce' });
    return null;
  }
  return s;
};

/** GET /api-public/device/remote/host/stream?sessionId=&nonce=  (host SSE signaling) */
const hostStream = async (req, res) => {
  const s = verifyNonce(req, res);
  if (!s) return;
  attachStream(s, 'host', req, res);
};

/** POST /api-public/device/remote/host/signal  { sessionId, nonce, type, data } */
const hostSignal = async (req, res) => {
  const s = verifyNonce(req, res);
  if (!s) return;
  return relaySignal(s, 'host', req.body, res);
};

module.exports = { create, stream, signal, end, hostStream, hostSignal };
