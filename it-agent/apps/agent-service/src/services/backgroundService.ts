import cron from 'node-cron';
import crypto from 'crypto';
import si from 'systeminformation';
import { getInstalledApps } from 'get-installed-apps';
import { getOfficeProducts, getWindowsLicense, SYSTEM_OBJECT } from '../utils/systemHelper';
import { apiGet, apiPost, showWinNotification } from '../utils/apiHelper';
import { readConfig, writeConfig } from '../config/agentConfig';

// Hàm an toàn bọc try-catch
const safe = <T extends (...args: any[]) => Promise<any>>(fn: T) => {
    return async (...args: Parameters<T>): Promise<ReturnType<T> | null> => {
        try {
        return await fn(...args);
        } catch (e: any) {
        console.error(`[${fn.name}]`, e.message);
        return null;
        }
    };
};

const hash = (data: any): string =>
  crypto.createHash('md5').update(JSON.stringify(data)).digest('hex');

/* ======================== HEARTBEAT ======================== */
const heartbeat = safe(async () => {
    const currentConfig = readConfig();
    if (!currentConfig) return;

    if (!currentConfig.device) return;

    await apiPost(`api-public/device/heartbeat/${currentConfig.device}`, {
        online: true,
    });
});

/* ======================== DEVICE INFO UPDATE ======================== */
const updateInformation = safe(async () => {
    const interfaces = await si.networkInterfaces();
    const defaultIF = interfaces.find(i => i.default && i.mac);
    if (!defaultIF) return;

    const res = await apiGet(`api-public/device/update-info-agent/${defaultIF.mac}`);
    const resultData = res?.data?.result;
    
    if (!resultData) return;

    const { info, options } = resultData;

    writeConfig({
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
    const system = await si.get(SYSTEM_OBJECT as any);
    const services = await si.services('*');
    const apps = await getInstalledApps();

    return {
        ...system,
        program: apps,
        services: services
    };
};

const inventoryJob = safe(async () => {
    const currentConfig = readConfig();
    if (!currentConfig) return;

    if (!currentConfig.device) return;
  
    const inventory = await collectInventory();
    if (!inventory) return;

    const inventoryHash = hash(inventory);
    if (inventoryHash === currentConfig.lastInventoryHash) {
        return;
    }

    const res = await apiPost(`api-public/device/inventory/${currentConfig.device}`, {
        ...inventory
    });

    if (res && res.data && res.data.success) {
        writeConfig({
        lastInventoryHash: inventoryHash,
        lastInventoryAt: Date.now()
        });

        if (res.data.isViolated === true) {
        showWinNotification('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm');
        }
    }
});

/* ======================== LICENSE ======================== */
const licenseJob = safe(async () => {
    const currentConfig = readConfig();
    if (!currentConfig) return;

    if (Date.now() - (currentConfig.lastLicenseScan || 0) < 86400000) return;

    const office = await getOfficeProducts();
    const windows = await getWindowsLicense();

    await apiPost(`api-public/device/license/${currentConfig.device}`, {
        office: office,
        windowsKey: windows
    });

    writeConfig({
        lastLicenseScan: Date.now()
    });
});

/* ======================== DEVICE REGISTER ======================== */
export const registerDeviceIfNeeded = async () => {
    const currentConfig = readConfig();
    if (!currentConfig) return;

    if (currentConfig.device) return;

    const inventory = await collectInventory();
    if (!inventory) return;

    const office = await getOfficeProducts();
    const windows = getWindowsLicense();

    const payload = {
        ...inventory,
        office,
        windows,
        info: currentConfig
    };

    const res = await apiPost('api-public/device/create', payload);
    if (!res?.data?.success) return;

    writeConfig({
        device: res.data.result._id,
        lastInventoryHash: hash(inventory)
    });
};

/* ======================== INIT CRON JOBS ======================== */
export const initCronJobs = () => {
    cron.schedule('10,40 * * * *', inventoryJob);  
    cron.schedule('*/5 * * * *', heartbeat);    
    cron.schedule('20 * * * *', licenseJob);    
    cron.schedule('*/5 * * * *', updateInformation); 
};