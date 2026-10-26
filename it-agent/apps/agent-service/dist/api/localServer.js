"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLocalServer = createLocalServer;
const express_1 = __importDefault(require("express"));
const axios_1 = __importDefault(require("axios"));
const systeminformation_1 = __importDefault(require("systeminformation"));
// @ts-ignore
const get_installed_apps_1 = require("get-installed-apps");
const agentConfig_1 = require("../config/agentConfig");
const systemHelper_1 = require("../utils/systemHelper");
const licenseService_1 = require("../services/licenseService");
const systemService_1 = require("../services/systemService");
const cmdExecutor_1 = require("../utils/cmdExecutor");
const apiHelper_1 = require("../utils/apiHelper");
const backgroundService_1 = require("../services/backgroundService");
const usbService_1 = require("../services/usbService");
const access_1 = require("./access");
const events_1 = require("./events");
const version_1 = require("../version");
const logger_1 = require("../utils/logger");
const startedAt = new Date().toISOString();
const ok = (res, message, result = null, extra = {}) => res.status(200).json({ success: true, result, message, ...extra });
/**
 * Local API of the agent. Every route declares who may call it (see access.ts):
 *  local   – desktop app on this machine (loopback)
 *  backend – the configured server (backend calls the agent at the device's LAN address)
 * The protocol is documented in IT_AGENT_COMMUNICATION_CONTRACT.md.
 */
function createLocalServer() {
    const app = (0, express_1.default)();
    app.disable('x-powered-by');
    app.use(access_1.rejectBrowserRequests);
    app.use(express_1.default.json({ limit: '256kb' }));
    /* ======================== HEALTH / STATUS ======================== */
    app.get('/ping', (0, access_1.allow)('any'), (_req, res) => {
        ok(res, 'Hello from your REST API!');
    });
    // For the desktop: what the service is doing, so the UI shows real state instead of guessing.
    app.get('/status', (0, access_1.allow)('local'), (_req, res) => {
        const config = (0, agentConfig_1.readConfig)();
        ok(res, 'Agent status', {
            protocolVersion: version_1.PROTOCOL_VERSION,
            agentVersion: version_1.AGENT_VERSION,
            pid: process.pid,
            startedAt,
            configReadable: config !== null,
            device: { registered: Boolean(config?.device), id: config?.device ?? null },
            registration: {
                username: config?.username ?? null,
                factory: config?.factory ?? null,
                part: config?.part ?? null,
            },
            backend: { server: config?.server ?? null, ...backgroundService_1.backendState },
            policies: {
                lockSetting: Boolean(config?.lockSetting),
                lockInstall: Boolean(config?.lockInstall),
                lockTaskMgr: Boolean(config?.lockTaskMgr),
                lockBluetooth: Boolean(config?.lockBluetooth),
            },
            desktopSessions: (0, events_1.subscriberCount)(),
        });
    });
    app.get('/events', (0, access_1.allow)('local'), (req, res) => (0, events_1.subscribe)(req, res));
    /* ======================== DESKTOP (local) ======================== */
    app.get('/config', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const data = (0, agentConfig_1.readConfig)();
        if (!data) {
            return res.status(404).json({ success: false, message: "Config not found" });
        }
        return res.status(200).json({ success: true, result: data });
    }));
    // Registration form of the desktop: who uses this device and where. Only these three fields
    // are accepted (the old handler merged the whole body into config, so any caller could
    // replace the server address or device id).
    app.post('/information', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const info = parseRegistration(req.body);
        const merged = { ...(0, agentConfig_1.readConfig)(), ...info };
        const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
        const apps = await (0, get_installed_apps_1.getInstalledApps)();
        const office = await (0, systemHelper_1.getOfficeProducts)();
        const devicePayload = {
            ...system,
            program: apps,
            info: merged,
            office,
            windowsKey: (0, licenseService_1.cleanSlmgrJson)((0, licenseService_1.getSlmgrInfo)())
        };
        const response = await (0, apiHelper_1.apiPost)('api-public/device/create', devicePayload);
        if (!response.data?.success || !response.data.result?._id) {
            throw new Error(response.data?.message || 'Server did not accept the registration');
        }
        // Persist only after the server accepted it, so a failed attempt leaves config unchanged.
        if (!(0, agentConfig_1.writeConfig)({ ...info, device: response.data.result._id })) {
            throw new Error('Registered on the server but the local configuration could not be saved');
        }
        return ok(res, 'Update informaiton success !!', { device: response.data.result._id });
    }));
    // Recover a previous registration by this machine's MAC address. Same source as the
    // background "update-information" job: ask the server what this MAC was registered as,
    // persist it to config.json, and return it so the desktop can prefill the form. The point
    // is that after a machine is reinstalled the user gets back their username/factory/part
    // without retyping them. A MAC the server has never seen is a normal "not found".
    app.get('/recover', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const interfaces = await systeminformation_1.default.networkInterfaces();
        const list = Array.isArray(interfaces) ? interfaces : [interfaces];
        const nic = list.find((i) => i.default && i.mac) || list.find((i) => i.mac && !i.internal && !i.virtual);
        const mac = nic?.mac;
        if (!mac)
            throw new apiHelper_1.ValidationError('No network interface with a MAC address was found');
        let result = null;
        try {
            const response = await (0, apiHelper_1.apiGet)(`api-public/device/update-info-agent/${encodeURIComponent(mac)}`);
            result = response?.data?.success ? response.data.result : null;
        }
        catch (err) {
            // 404 = the server has no device for this MAC yet (e.g. first install): a normal
            // "nothing to recover", not a failure. Anything else is a real server/transport error.
            if (axios_1.default.isAxiosError(err) && err.response?.status === 404) {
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
        const saved = (0, agentConfig_1.writeConfig)({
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
        return ok(res, saved
            ? 'Recovered registration from the server'
            : 'Recovered from the server, but the local configuration could not be saved', { found: true, saved, mac, ...recovered });
    }));
    // Desktop pulls the currently-plugged unauthorized USB storage devices and shows the
    // prompt. This is the reliable path: it does not depend on the SSE push being delivered.
    app.get('/usb/scan', (0, access_1.allow)('local'), (_req, res) => {
        ok(res, 'Unauthorized USB devices', { devices: (0, usbService_1.listUnauthorized)() });
    });
    // Desktop → agent: the user pressed "send request" on the USB prompt. Forwarded to
    // the backend scoped to this machine; this NEVER grants access (stays pending).
    app.post('/usb/request', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const usbId = typeof req.body?.usbId === 'string' ? req.body.usbId.trim() : '';
        const requestedBy = typeof req.body?.requestedBy === 'string' ? req.body.requestedBy.trim().slice(0, 100) : '';
        if (!usbId)
            throw new apiHelper_1.ValidationError('usbId is required');
        const result = await (0, usbService_1.submitUsbRequest)(usbId, requestedBy);
        if (!result.ok) {
            return res.status(502).json({ success: false, result: null, message: result.message || 'Request failed' });
        }
        return ok(res, result.message || 'Request submitted', { status: result.status });
    }));
    app.get('/factory', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const { data } = await (0, apiHelper_1.apiGet)('api-public/factory/listAll');
        return ok(res, 'Factories', Array.isArray(data?.result) ? data.result : []);
    }));
    app.get('/part', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const { data } = await (0, apiHelper_1.apiGet)('api-public/part/listAll');
        return ok(res, 'Parts', Array.isArray(data?.result) ? data.result : []);
    }));
    // si.get() with a caller-chosen selection of systeminformation functions.
    app.post('/system', (0, access_1.allow)('local'), (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const obj = req.body;
        if (!obj || typeof obj !== 'object' || Array.isArray(obj))
            throw new apiHelper_1.ValidationError('Body must be an object');
        const system = await systeminformation_1.default.get(obj);
        return ok(res, 'Get system information success', system);
    }));
    /* ======================== SERVER (backend) ======================== */
    app.get('/systeminformation', (0, access_1.allow)('backend'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
        return ok(res, 'Get system information success', system);
    }));
    app.get('/installed-apps', (0, access_1.allow)('backend'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const apps = await (0, get_installed_apps_1.getInstalledApps)();
        return ok(res, 'Get installed apps success', apps);
    }));
    app.get('/tracking', (0, access_1.allow)('backend'), (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const config = (0, agentConfig_1.readConfig)();
        const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
        const apps = await (0, get_installed_apps_1.getInstalledApps)();
        const office = await (0, systemHelper_1.getOfficeProducts)();
        const slmgrInfo = (0, licenseService_1.getSlmgrInfo)();
        return ok(res, 'Get tracking information success', {
            ...system,
            program: apps,
            info: config,
            office,
            windowsKey: (0, licenseService_1.cleanSlmgrJson)(slmgrInfo)
        });
    }));
    /* ======================== HOOKS (backend) ======================== */
    const hooks = express_1.default.Router();
    hooks.use((0, access_1.allow)('backend'));
    hooks.use((req, _res, next) => {
        logger_1.log.info('hook.called', { path: req.path, source: (0, access_1.normalizeAddress)(req.socket.remoteAddress) });
        next();
    });
    hooks.post('/violation', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const { message } = req.body || {};
        if (typeof message !== 'string' || !message.trim()) {
            throw new apiHelper_1.ValidationError('Message is required');
        }
        const delivered = (0, apiHelper_1.notifyUser)(message.slice(0, 500));
        return ok(res, delivered ? 'Hooking action success !' : 'No user session is connected; notification not shown', null, { delivered });
    }));
    // block/unblock policies: the success message is shown to the logged-in user(s) afterwards.
    const policy = (path, apply, notice) => hooks.post(path, (0, apiHelper_1.asyncHandler)(async (_, res) => {
        await apply();
        const delivered = (0, apiHelper_1.notifyUser)(notice, 'IT Agent');
        return ok(res, 'Hooking action success !', null, { delivered });
    }));
    policy('/block-setting', systemService_1.lockSetting, '[Success] Khóa truy cập cài đặt thành công');
    policy('/unblock-setting', systemService_1.unlockSetting, '[Success] Mở khóa truy cập cài đặt thành công');
    policy('/block-usbstor', systemService_1.lockUSB, '[Success] Khóa cổng USB thành công');
    policy('/unblock-usbstor', systemService_1.unlockUSB, '[Success] Mở khóa cổng USB thành công');
    policy('/block-install', systemService_1.enableInstallBlock, '[Success] Khóa cài đặt ứng dụng thành công');
    policy('/unblock-install', systemService_1.disableInstallBlock, '[Success] Mở khóa cài đặt ứng dụng thành công');
    policy('/block-task-manager', systemService_1.startBlockTaskManager, '[Success] Khóa taskmanager thành công');
    policy('/unblock-task-manager', systemService_1.stopBlockTaskManager, '[Success] Mở khóa taskmanager thành công');
    policy('/block-network', systemService_1.lockNetwork, '[Success] Khóa mạng thành công');
    policy('/unblock-network', systemService_1.unlockNetwork, '[Success] Mở khóa mạng thành công');
    policy('/block-bluetooth', systemService_1.lockBluetooth, '[Success] Khóa bluetooth thành công');
    policy('/unblock-bluetooth', systemService_1.unlockBluetooth, '[Success] Mở khóa bluetooth thành công');
    // The service cannot lock a user's workstation from session 0; the desktop app in each
    // session does it. Fails when no desktop is connected rather than claiming success.
    hooks.post('/lock-screen', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const delivered = (0, events_1.publish)({ type: 'lock-screen' });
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
    hooks.post('/exec-cmd', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const { cmd, cwd, timeout } = req.body || {};
        logger_1.log.info('hook.exec_cmd', { length: typeof cmd === 'string' ? cmd.length : 0 });
        const result = await (0, cmdExecutor_1.executeCmd)({ cmd, cwd, timeout });
        return ok(res, 'Command executed successfully', result);
    }));
    // Remote desktop needs screen capture and input injection inside the user's session, which a
    // session-0 service cannot do (the previous implementation imported Electron APIs that do not
    // exist under node.exe, so it always failed). Reported explicitly until it moves to the desktop.
    hooks.post('/start-remote', (0, apiHelper_1.asyncHandler)(async () => {
        throw new systemService_1.NotSupportedError('Remote desktop is not available from the background service');
    }));
    hooks.post('/stop-remote', (_req, res) => {
        ok(res, 'No remote session is running');
    });
    app.use('/hook', hooks);
    app.use((req, res) => {
        res.status(404).json({ success: false, result: null, message: `Unknown endpoint ${req.method} ${req.path}` });
    });
    // Malformed / oversized JSON bodies and other synchronous errors.
    app.use((err, req, res, _next) => {
        const status = err?.type === 'entity.too.large' ? 413 : err?.type === 'entity.parse.failed' ? 400 : 500;
        logger_1.log.warn('api.bad_request', { path: req.path, status, error: err?.message });
        res.status(status).json({ success: false, result: null, message: status === 500 ? 'Internal error' : err.message });
    });
    return app;
}
function parseRegistration(body) {
    if (!body || typeof body !== 'object')
        throw new apiHelper_1.ValidationError('Body must be an object');
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    if (!username || username.length > 100)
        throw new apiHelper_1.ValidationError('username is required (max 100 characters)');
    const info = { username };
    for (const key of ['factory', 'part']) {
        if (body[key] === undefined || body[key] === null || body[key] === '')
            continue;
        if (!(0, agentConfig_1.isObjectId)(body[key]))
            throw new apiHelper_1.ValidationError(`${key} is not a valid id`);
        info[key] = body[key];
    }
    return info;
}
