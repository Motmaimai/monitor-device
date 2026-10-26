"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.stopCronJobs = exports.initCronJobs = exports.registerDeviceIfNeeded = exports.backendState = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const crypto_1 = __importDefault(require("crypto"));
const systeminformation_1 = __importDefault(require("systeminformation"));
const get_installed_apps_1 = require("get-installed-apps");
const systemHelper_1 = require("../utils/systemHelper");
const apiHelper_1 = require("../utils/apiHelper");
const agentConfig_1 = require("../config/agentConfig");
const usbService_1 = require("./usbService");
const logger_1 = require("../utils/logger");
/** Backend connectivity as last observed; exposed to the desktop through GET /status. */
exports.backendState = {
    lastHeartbeatAt: null,
    lastSuccessAt: null,
    lastError: null,
    lastErrorAt: null,
};
const recordSuccess = () => {
    exports.backendState.lastSuccessAt = new Date().toISOString();
    exports.backendState.lastError = null;
};
const recordFailure = (job, err) => {
    exports.backendState.lastError = `${job}: ${(0, logger_1.errorMessage)(err)}`;
    exports.backendState.lastErrorAt = new Date().toISOString();
};
// Runs a job, never concurrently with itself, and records the outcome instead of throwing.
const running = new Set();
const job = (name, fn) => async () => {
    if (running.has(name)) {
        logger_1.log.warn('job.skipped_still_running', { job: name });
        return;
    }
    running.add(name);
    try {
        await fn();
    }
    catch (err) {
        recordFailure(name, err);
        logger_1.log.error('job.failed', { job: name, error: (0, logger_1.errorMessage)(err) });
    }
    finally {
        running.delete(name);
    }
};
const hash = (data) => crypto_1.default.createHash('md5').update(JSON.stringify(data)).digest('hex');
/* ======================== HEARTBEAT ======================== */
const heartbeat = job('heartbeat', async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig)
        return;
    // Registration failed earlier (e.g. server unreachable at boot): retry here until it succeeds.
    if (!currentConfig.device) {
        await (0, exports.registerDeviceIfNeeded)();
        return;
    }
    await (0, apiHelper_1.apiPost)(`api-public/device/heartbeat/${currentConfig.device}`, {
        online: true,
    });
    exports.backendState.lastHeartbeatAt = new Date().toISOString();
    recordSuccess();
});
/* ======================== DEVICE INFO UPDATE ======================== */
const updateInformation = job('update-information', async () => {
    const interfaces = await systeminformation_1.default.networkInterfaces();
    const list = Array.isArray(interfaces) ? interfaces : [interfaces];
    const defaultIF = list.find((i) => i.default && i.mac);
    if (!defaultIF)
        return;
    const res = await (0, apiHelper_1.apiGet)(`api-public/device/update-info-agent/${defaultIF.mac}`);
    const resultData = res?.data?.result;
    recordSuccess();
    if (!resultData)
        return;
    const { info, options = {} } = resultData;
    (0, agentConfig_1.writeConfig)({
        username: info?.username,
        factory: info?.factory?._id,
        part: info?.part?._id,
        lockSetting: !!options.blockSetting,
        lockUSB: !!options.blockUsb,
        lockNetwork: !!options.blockNetwork,
        lockBluetooth: !!options.blockBluetooth,
        lockInstall: !!options.blockInstall,
        lockTaskMgr: !!options.blockTaskManager,
        lastOfficeScan: Date.now(),
    });
});
/* ======================== INVENTORY ======================== */
const collectInventory = async () => {
    const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
    const services = await systeminformation_1.default.services('*');
    const apps = await (0, get_installed_apps_1.getInstalledApps)();
    return {
        ...system,
        program: apps,
        services: services,
    };
};
const inventoryJob = job('inventory', async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig?.device)
        return;
    const inventory = await collectInventory();
    const inventoryHash = hash(inventory);
    if (inventoryHash === currentConfig.lastInventoryHash)
        return;
    const res = await (0, apiHelper_1.apiPost)(`api-public/device/inventory/${currentConfig.device}`, {
        ...inventory,
    });
    recordSuccess();
    if (res?.data?.success) {
        (0, agentConfig_1.writeConfig)({
            lastInventoryHash: inventoryHash,
            lastInventoryAt: Date.now(),
        });
        if (res.data.isViolated === true) {
            (0, apiHelper_1.notifyUser)('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm');
        }
    }
});
/* ======================== LICENSE ======================== */
const licenseJob = job('license', async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig?.device)
        return;
    if (Date.now() - (currentConfig.lastLicenseScan || 0) < 86400000)
        return;
    const office = await (0, systemHelper_1.getOfficeProducts)();
    const windows = await (0, systemHelper_1.getWindowsLicense)();
    await (0, apiHelper_1.apiPost)(`api-public/device/license/${currentConfig.device}`, {
        office: office,
        windowsKey: windows,
    });
    recordSuccess();
    (0, agentConfig_1.writeConfig)({
        lastLicenseScan: Date.now(),
    });
});
/* ======================== DEVICE REGISTER ======================== */
const registerDeviceIfNeeded = async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig || currentConfig.device)
        return;
    const inventory = await collectInventory();
    const office = await (0, systemHelper_1.getOfficeProducts)();
    const windows = await (0, systemHelper_1.getWindowsLicense)();
    const payload = {
        ...inventory,
        office,
        windows,
        info: currentConfig,
    };
    const res = await (0, apiHelper_1.apiPost)('api-public/device/create', payload);
    if (!res?.data?.success || !res.data.result?._id) {
        throw new Error(res?.data?.message || 'Server did not accept the device registration');
    }
    (0, agentConfig_1.writeConfig)({
        device: res.data.result._id,
        lastInventoryHash: hash(inventory),
    });
    recordSuccess();
    logger_1.log.info('device.registered', { device: res.data.result._id });
};
exports.registerDeviceIfNeeded = registerDeviceIfNeeded;
/* ======================== INIT CRON JOBS ======================== */
const tasks = [];
const initCronJobs = () => {
    tasks.push(node_cron_1.default.schedule('10,40 * * * *', inventoryJob));
    tasks.push(node_cron_1.default.schedule('*/5 * * * *', heartbeat));
    tasks.push(node_cron_1.default.schedule('20 * * * *', licenseJob));
    tasks.push(node_cron_1.default.schedule('*/5 * * * *', updateInformation));
    // Keep the USB access policy fresh so an approve/revoke on the server is enforced within
    // about a minute even without re-plugging the device.
    tasks.push(node_cron_1.default.schedule('* * * * *', job('usb-policy-sync', usbService_1.syncUsbPolicies)));
    // Report in right away instead of waiting up to five minutes after boot.
    void heartbeat();
};
exports.initCronJobs = initCronJobs;
const stopCronJobs = () => {
    tasks.splice(0).forEach((task) => task.stop());
};
exports.stopCronJobs = stopCronJobs;
