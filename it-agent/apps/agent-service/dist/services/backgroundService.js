"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.initCronJobs = exports.registerDeviceIfNeeded = void 0;
const node_cron_1 = __importDefault(require("node-cron"));
const crypto_1 = __importDefault(require("crypto"));
const systeminformation_1 = __importDefault(require("systeminformation"));
const get_installed_apps_1 = require("get-installed-apps");
const systemHelper_1 = require("../utils/systemHelper");
const apiHelper_1 = require("../utils/apiHelper");
const agentConfig_1 = require("../config/agentConfig");
// Hàm an toàn bọc try-catch
const safe = (fn) => {
    return async (...args) => {
        try {
            return await fn(...args);
        }
        catch (e) {
            console.error(`[${fn.name}]`, e.message);
            return null;
        }
    };
};
const hash = (data) => crypto_1.default.createHash('md5').update(JSON.stringify(data)).digest('hex');
/* ======================== HEARTBEAT ======================== */
const heartbeat = safe(async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig)
        return;
    if (!currentConfig.device)
        return;
    await (0, apiHelper_1.apiPost)(`api-public/device/heartbeat/${currentConfig.device}`, {
        online: true,
    });
});
/* ======================== DEVICE INFO UPDATE ======================== */
const updateInformation = safe(async () => {
    const interfaces = await systeminformation_1.default.networkInterfaces();
    const defaultIF = interfaces.find(i => i.default && i.mac);
    if (!defaultIF)
        return;
    const res = await (0, apiHelper_1.apiGet)(`api-public/device/update-info-agent/${defaultIF.mac}`);
    const resultData = res?.data?.result;
    if (!resultData)
        return;
    const { info, options } = resultData;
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
        lastOfficeScan: Date.now()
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
        services: services
    };
};
const inventoryJob = safe(async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig)
        return;
    if (!currentConfig.device)
        return;
    const inventory = await collectInventory();
    if (!inventory)
        return;
    const inventoryHash = hash(inventory);
    if (inventoryHash === currentConfig.lastInventoryHash) {
        return;
    }
    const res = await (0, apiHelper_1.apiPost)(`api-public/device/inventory/${currentConfig.device}`, {
        ...inventory
    });
    if (res && res.data && res.data.success) {
        (0, agentConfig_1.writeConfig)({
            lastInventoryHash: inventoryHash,
            lastInventoryAt: Date.now()
        });
        if (res.data.isViolated === true) {
            (0, apiHelper_1.showWinNotification)('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm');
        }
    }
});
/* ======================== LICENSE ======================== */
const licenseJob = safe(async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig)
        return;
    if (Date.now() - (currentConfig.lastLicenseScan || 0) < 86400000)
        return;
    const office = await (0, systemHelper_1.getOfficeProducts)();
    const windows = await (0, systemHelper_1.getWindowsLicense)();
    await (0, apiHelper_1.apiPost)(`api-public/device/license/${currentConfig.device}`, {
        office: office,
        windowsKey: windows
    });
    (0, agentConfig_1.writeConfig)({
        lastLicenseScan: Date.now()
    });
});
/* ======================== DEVICE REGISTER ======================== */
const registerDeviceIfNeeded = async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig)
        return;
    if (currentConfig.device)
        return;
    const inventory = await collectInventory();
    if (!inventory)
        return;
    const office = await (0, systemHelper_1.getOfficeProducts)();
    const windows = (0, systemHelper_1.getWindowsLicense)();
    const payload = {
        ...inventory,
        office,
        windows,
        info: currentConfig
    };
    const res = await (0, apiHelper_1.apiPost)('api-public/device/create', payload);
    if (!res?.data?.success)
        return;
    (0, agentConfig_1.writeConfig)({
        device: res.data.result._id,
        lastInventoryHash: hash(inventory)
    });
};
exports.registerDeviceIfNeeded = registerDeviceIfNeeded;
/* ======================== INIT CRON JOBS ======================== */
const initCronJobs = () => {
    node_cron_1.default.schedule('10,40 * * * *', inventoryJob);
    node_cron_1.default.schedule('*/5 * * * *', heartbeat);
    node_cron_1.default.schedule('20 * * * *', licenseJob);
    node_cron_1.default.schedule('*/5 * * * *', updateInformation);
};
exports.initCronJobs = initCronJobs;
