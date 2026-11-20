import express from 'express';
import axios from 'axios';
import si from 'systeminformation';
// @ts-ignore
import { getInstalledApps } from 'get-installed-apps';
import { readConfig, writeConfig, isObjectId } from '../config/agentConfig';
import { SYSTEM_OBJECT, getOfficeProducts } from '../utils/systemHelper';
import { getSlmgrInfo, cleanSlmgrJson } from '../services/licenseService';
import {
  lockSetting, unlockSetting, lockUSB, unlockUSB,
  enableInstallBlock, disableInstallBlock,
  startBlockTaskManager, stopBlockTaskManager,
  lockNetwork, unlockNetwork,
  lockBluetooth, unlockBluetooth,
} from '../services/systemService';
import { executeCmd, startCommand, cancelCommand, subscribeCommand, CommandRejectedError } from '../utils/cmdExecutor';
import { apiGet, apiPost, asyncHandler, notifyUser, ValidationError } from '../utils/apiHelper';
import { backendState } from '../services/backgroundService';
import { submitUsbRequest, listUnauthorized, setUsbManagement } from '../services/usbService';
import { allow, rejectBrowserRequests, normalizeAddress } from './access';
import { subscribe, publish, subscriberCount } from './events';
import { AGENT_VERSION, PROTOCOL_VERSION } from '../version';
import { log } from '../utils/logger';

const startedAt = new Date().toISOString();

const ok = (res: express.Response, message: string, result: unknown = null, extra: object = {}) =>
  res.status(200).json({ success: true, result, message, ...extra });

/**
 * Local API of the agent. Every route declares who may call it (see access.ts):
 *  local   – desktop app on this machine (loopback)
 *  backend – the configured server (backend calls the agent at the device's LAN address)
 * The protocol is documented in IT_AGENT_COMMUNICATION_CONTRACT.md.
 */
export function createLocalServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(rejectBrowserRequests);
  app.use(express.json({ limit: '256kb' }));

  /* ======================== HEALTH / STATUS ======================== */

  app.get('/ping', allow('any'), (_req, res) => {
    ok(res, 'Hello from your REST API!');
  });

  // For the desktop: what the service is doing, so the UI shows real state instead of guessing.
  app.get('/status', allow('local'), (_req, res) => {
    const config = readConfig();
    ok(res, 'Agent status', {
      protocolVersion: PROTOCOL_VERSION,
      agentVersion: AGENT_VERSION,
      pid: process.pid,
      startedAt,
      configReadable: config !== null,
      device: { registered: Boolean(config?.device), id: config?.device ?? null },
      registration: {
        username: config?.username ?? null,
        factory: config?.factory ?? null,
        part: config?.part ?? null,
      },
      backend: { server: config?.server ?? null, ...backendState },
      policies: {
        usbManagementEnabled: config?.usbManagementEnabled === true,
        usbRestorePending: Array.isArray(config?.usbDisabledInstances) && config.usbDisabledInstances.length > 0 && config.usbManagementEnabled !== true,
        lockSetting: Boolean(config?.lockSetting),
        lockInstall: Boolean(config?.lockInstall),
        lockTaskMgr: Boolean(config?.lockTaskMgr),
        lockBluetooth: Boolean(config?.lockBluetooth),
      },
      desktopSessions: subscriberCount(),
    });
  });

  app.get('/events', allow('local'), (req, res) => subscribe(req, res));

  /* ======================== DESKTOP (local) ======================== */

  app.post('/security/authorize', allow('local'), asyncHandler(async (req, res) => {
    const { password, operation } = req.body || {};
    if (typeof password !== 'string' || !password || password.length > 256 || !['usb-enable', 'usb-disable'].includes(operation)) throw new ValidationError('Invalid security request');
    try {
      const response = await apiPost('api-public/agent-security/verify', { password, operation });
      if (response.data?.success !== true || response.data?.result?.allowed !== true) return res.status(403).json({ success: false, message: 'Authorization denied' });
    } catch {
      return res.status(403).json({ success: false, message: 'Không xác thực được mật khẩu trên server. Kiểm tra mật khẩu và kết nối.' });
    }
    await setUsbManagement(operation === 'usb-enable');
    publish({ type: 'status', reason: 'security-policy-changed' });
    return ok(res, 'Authorized', { allowed: true });
  }));

  app.get('/config', allow('local'), asyncHandler(async (_, res) => {
    const data = readConfig();

    if (!data) {
      return res.status(404).json({ success: false, message: "Config not found" });
    }

    return res.status(200).json({ success: true, result: data });
  }));

  // Registration form of the desktop: who uses this device and where. Only these three fields
  // are accepted (the old handler merged the whole body into config, so any caller could
  // replace the server address or device id).
  app.post('/information', allow('local'), asyncHandler(async (req, res) => {
    const info = parseRegistration(req.body);
    const merged = { ...readConfig(), ...info };

    const system = await si.get(SYSTEM_OBJECT);
    const apps = await getInstalledApps();
    const office = await getOfficeProducts();

    const devicePayload = {
      ...system,
      program: apps,
      info: merged,
      office,
      windowsKey: cleanSlmgrJson(getSlmgrInfo())
    };

    const response = await apiPost('api-public/device/create', devicePayload);
    if (!response.data?.success || !response.data.result?._id) {
      throw new Error(response.data?.message || 'Server did not accept the registration');
    }

    // Persist only after the server accepted it, so a failed attempt leaves config unchanged.
    if (!writeConfig({ ...info, device: response.data.result._id })) {
      throw new Error('Registered on the server but the local configuration could not be saved');
    }

    return ok(res, 'Update informaiton success !!', { device: response.data.result._id });
  }));

  // Recover a previous registration by this machine's MAC address. Same source as the
  // background "update-information" job: ask the server what this MAC was registered as,
  // persist it to config.json, and return it so the desktop can prefill the form. The point
  // is that after a machine is reinstalled the user gets back their username/factory/part
  // without retyping them. A MAC the server has never seen is a normal "not found".
  app.get('/recover', allow('local'), asyncHandler(async (_, res) => {
    const interfaces = await si.networkInterfaces();
    const list = Array.isArray(interfaces) ? interfaces : [interfaces];
    const nic =
      list.find((i) => i.default && i.mac) || list.find((i) => i.mac && !i.internal && !i.virtual);
    const mac = nic?.mac;
    if (!mac) throw new ValidationError('No network interface with a MAC address was found');

    let result: any = null;
    try {
      const response = await apiGet(`api-public/device/update-info-agent/${encodeURIComponent(mac)}`);
      result = response?.data?.success ? response.data.result : null;
    } catch (err) {
      // 404 = the server has no device for this MAC yet (e.g. first install): a normal
      // "nothing to recover", not a failure. Anything else is a real server/transport error.
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        return ok(res, 'No previous registration was found for this MAC', { found: false, mac });
      }
      throw err;
    }

    if (!result?.info) {
      return ok(res, 'No previous registration was found for this MAC', { found: false, mac });
    }

    const { info, options = {} } = result;
    const recovered = {
      username: typeof info.username === 'string' ? info.username : '',
      factory: info.factory?._id ?? null,
      part: info.part?._id ?? null,
    };

    // Persist to config.json, mirroring the fields the update-information job writes, so the
    // service picks up the recovered identity and policies right away.
    const saved = writeConfig({
      username: recovered.username || undefined,
      factory: recovered.factory || undefined,
      part: recovered.part || undefined,
      lockSetting: !!options.blockSetting,
      lockUSB: !!options.blockUsb,
      lockNetwork: !!options.blockNetwork,
      lockBluetooth: !!options.blockBluetooth,
      lockInstall: !!options.blockInstall,
      lockTaskMgr: !!options.blockTaskManager,
    });

    return ok(
      res,
      saved
        ? 'Recovered registration from the server'
        : 'Recovered from the server, but the local configuration could not be saved',
      { found: true, saved, mac, ...recovered }
    );
  }));

  // Desktop pulls the currently-plugged unauthorized USB storage devices and shows the
  // prompt. This is the reliable path: it does not depend on the SSE push being delivered.
  app.get('/usb/scan', allow('local'), (_req, res) => {
    ok(res, 'Unauthorized USB devices', { devices: listUnauthorized() });
  });

  // Desktop → agent: the user pressed "send request" on the USB prompt. Forwarded to
  // the backend scoped to this machine; this NEVER grants access (stays pending).
  app.post('/usb/request', allow('local'), asyncHandler(async (req, res) => {
    const usbId = typeof req.body?.usbId === 'string' ? req.body.usbId.trim() : '';
    const requestedBy = typeof req.body?.requestedBy === 'string' ? req.body.requestedBy.trim().slice(0, 100) : '';
    if (!usbId) throw new ValidationError('usbId is required');
    const result = await submitUsbRequest(usbId, requestedBy);
    if (!result.ok) {
      return res.status(502).json({ success: false, result: null, message: result.message || 'Request failed' });
    }
    return ok(res, result.message || 'Request submitted', { status: result.status });
  }));

  app.get('/factory', allow('local'), asyncHandler(async (_, res) => {
    const { data } = await apiGet('api-public/factory/listAll');
    return ok(res, 'Factories', Array.isArray(data?.result) ? data.result : []);
  }));

  app.get('/part', allow('local'), asyncHandler(async (_, res) => {
    const { data } = await apiGet('api-public/part/listAll');
    return ok(res, 'Parts', Array.isArray(data?.result) ? data.result : []);
  }));

  // si.get() with a caller-chosen selection of systeminformation functions.
  app.post('/system', allow('local'), asyncHandler(async (req, res) => {
    const obj = req.body;
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new ValidationError('Body must be an object');
    const system = await si.get(obj);
    return ok(res, 'Get system information success', system);
  }));

  /* ======================== SERVER (backend) ======================== */

  app.get('/systeminformation', allow('backend'), asyncHandler(async (_, res) => {
    const system = await si.get(SYSTEM_OBJECT);
    return ok(res, 'Get system information success', system);
  }));

  app.get('/installed-apps', allow('backend'), asyncHandler(async (_, res) => {
    const apps = await getInstalledApps();
    return ok(res, 'Get installed apps success', apps);
  }));

  app.get('/tracking', allow('backend'), asyncHandler(async (_, res) => {
    const config = readConfig();
    const system = await si.get(SYSTEM_OBJECT);
    const apps = await getInstalledApps();
    const office = await getOfficeProducts();
    const slmgrInfo = getSlmgrInfo();

    return ok(res, 'Get tracking information success', {
      ...system,
      program: apps,
      info: config,
      office,
      windowsKey: cleanSlmgrJson(slmgrInfo)
    });
  }));

  /* ======================== HOOKS (backend) ======================== */

  const hooks = express.Router();
  hooks.use(allow('backend'));
  hooks.use((req, _res, next) => {
    log.info('hook.called', { path: req.path, source: normalizeAddress(req.socket.remoteAddress) });
    next();
  });

  hooks.post('/violation', asyncHandler(async (req, res) => {
    const { message } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      throw new ValidationError('Message is required');
    }
    const delivered = notifyUser(message.slice(0, 500));
    return ok(res, delivered ? 'Hooking action success !' : 'No user session is connected; notification not shown', null, { delivered });
  }));

  // block/unblock policies: the success message is shown to the logged-in user(s) afterwards.
  const policy = (path: string, apply: () => unknown, notice: string) =>
    hooks.post(path, asyncHandler(async (_, res) => {
      await apply();
      const delivered = notifyUser(notice, 'IT Agent');
      return ok(res, 'Hooking action success !', null, { delivered });
    }));

  policy('/block-setting', lockSetting, '[Success] Khóa truy cập cài đặt thành công');
  policy('/unblock-setting', unlockSetting, '[Success] Mở khóa truy cập cài đặt thành công');
  policy('/block-usbstor', lockUSB, '[Success] Khóa cổng USB thành công');
  policy('/unblock-usbstor', unlockUSB, '[Success] Mở khóa cổng USB thành công');
  policy('/block-install', enableInstallBlock, '[Success] Khóa cài đặt ứng dụng thành công');
  policy('/unblock-install', disableInstallBlock, '[Success] Mở khóa cài đặt ứng dụng thành công');
  policy('/block-task-manager', startBlockTaskManager, '[Success] Khóa taskmanager thành công');
  policy('/unblock-task-manager', stopBlockTaskManager, '[Success] Mở khóa taskmanager thành công');
  policy('/block-network', lockNetwork, '[Success] Khóa mạng thành công');
  policy('/unblock-network', unlockNetwork, '[Success] Mở khóa mạng thành công');
  policy('/block-bluetooth', lockBluetooth, '[Success] Khóa bluetooth thành công');
  policy('/unblock-bluetooth', unlockBluetooth, '[Success] Mở khóa bluetooth thành công');

  // The service cannot lock a user's workstation from session 0; the desktop app in each
  // session does it. Fails when no desktop is connected rather than claiming success.
  hooks.post('/lock-screen', asyncHandler(async (_, res) => {
    const delivered = publish({ type: 'lock-screen' });
    if (!delivered) {
      return res.status(409).json({
        success: false,
        result: null,
        message: 'No user session is connected to the agent; the screen was not locked',
        error: 'NO_DESKTOP_SESSION',
      });
    }
    return ok(res, 'Screen lock requested', null, { delivered });
  }));

  hooks.post('/exec-cmd', asyncHandler(async (req, res) => {
    const { cmd, cwd, timeout } = req.body || {};
    log.info('hook.exec_cmd', { length: typeof cmd === 'string' ? cmd.length : 0 });
    const result = await executeCmd({ cmd, cwd, timeout });
    return ok(res, 'Command executed successfully', result);
  }));

  /* ---- streaming command lifecycle (event-driven; backend relays to the web console) ---- */

  // Start a command and return its id immediately. Output is streamed via /cmd/stream/:id.
  hooks.post('/cmd/start', (req, res) => {
    const { cmd, cwd, timeout } = req.body || {};
    log.info('hook.cmd_start', { length: typeof cmd === 'string' ? cmd.length : 0 });
    try {
      const commandId = startCommand({ cmd, cwd, timeout });
      return ok(res, 'Command started', { commandId, state: 'running' });
    } catch (err) {
      if (err instanceof CommandRejectedError) {
        return res.status(400).json({ success: false, result: null, message: err.message, error: 'COMMAND_REJECTED' });
      }
      throw err;
    }
  });

  // NDJSON stream of output chunks + a terminal event. `fromSeq` resumes after a dropped reader.
  hooks.get('/cmd/stream/:commandId', (req, res) => {
    const { commandId } = req.params;
    const fromSeq = Number(req.query.fromSeq) || 0;
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    const writeLine = (obj: unknown): void => {
      if (!res.writableEnded) res.write(JSON.stringify(obj) + '\n');
    };
    const unsubscribe = subscribeCommand(
      commandId,
      fromSeq,
      (chunk) => writeLine({ type: 'chunk', ...chunk }),
      (snap) => {
        writeLine({ type: 'end', ...snap });
        if (!res.writableEnded) res.end();
      }
    );
    req.on('close', () => unsubscribe());
  });

  hooks.post('/cmd/cancel/:commandId', (req, res) => {
    const cancelled = cancelCommand(req.params.commandId);
    return ok(res, cancelled ? 'Command cancelled' : 'Command not running', { cancelled });
  });

  // Remote desktop runs in the desktop app (user session); the service only relays the signal.
  // The desktop connects to the backend signaling channel using sessionId + nonce. If no desktop
  // session is connected we say so (409) instead of pretending a host exists.
  hooks.post('/start-remote', (req, res) => {
    const { sessionId, mode, nonce, backendUrl, deviceId } = req.body || {};
    if (typeof sessionId !== 'string' || typeof nonce !== 'string' || typeof backendUrl !== 'string') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'sessionId, nonce and backendUrl are required',
      });
    }
    const delivered = publish({
      type: 'remote-start',
      sessionId,
      mode: mode === 'control' ? 'control' : 'view',
      nonce,
      backendUrl,
      deviceId: typeof deviceId === 'string' ? deviceId : '',
    });
    if (!delivered) {
      return res.status(409).json({
        success: false,
        result: null,
        message: 'No user session is connected to the agent; cannot host a remote session',
        error: 'NO_DESKTOP_SESSION',
      });
    }
    return ok(res, 'Remote host requested', { delivered });
  });

  hooks.post('/stop-remote', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    publish({ type: 'remote-stop', sessionId });
    return ok(res, 'Remote stop requested');
  });

  app.use('/hook', hooks);

  app.use((req, res) => {
    res.status(404).json({ success: false, result: null, message: `Unknown endpoint ${req.method} ${req.path}` });
  });

  // Malformed / oversized JSON bodies and other synchronous errors.
  app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err?.type === 'entity.too.large' ? 413 : err?.type === 'entity.parse.failed' ? 400 : 500;
    log.warn('api.bad_request', { path: req.path, status, error: err?.message });
    res.status(status).json({ success: false, result: null, message: status === 500 ? 'Internal error' : err.message });
  });

  return app;
}

function parseRegistration(body: any): { username: string; factory?: string; part?: string } {
  if (!body || typeof body !== 'object') throw new ValidationError('Body must be an object');
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  if (!username || username.length > 100) throw new ValidationError('username is required (max 100 characters)');
  const info: { username: string; factory?: string; part?: string } = { username };
  for (const key of ['factory', 'part'] as const) {
    if (body[key] === undefined || body[key] === null || body[key] === '') continue;
    if (!isObjectId(body[key])) throw new ValidationError(`${key} is not a valid id`);
    info[key] = body[key];
  }
  return info;
}
