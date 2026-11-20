import cron, { ScheduledTask } from 'node-cron';
import crypto from 'crypto';
import si from 'systeminformation';
import { getInstalledApps } from 'get-installed-apps';
import { getOfficeProducts, getWindowsLicense, SYSTEM_OBJECT } from '../utils/systemHelper';
import { apiGet, apiPost, notifyUser } from '../utils/apiHelper';
import { readConfig, writeConfig } from '../config/agentConfig';
import { syncUsbPolicies } from './usbService';
import { log, errorMessage } from '../utils/logger';
import { AGENT_VERSION } from '../version';

/** Backend connectivity as last observed; exposed to the desktop through GET /status. */
export const backendState = {
  lastHeartbeatAt: null as string | null,
  lastSuccessAt: null as string | null,
  lastError: null as string | null,
  lastErrorAt: null as string | null,
};

const recordSuccess = () => {
  backendState.lastSuccessAt = new Date().toISOString();
  backendState.lastError = null;
};

const recordFailure = (job: string, err: unknown) => {
  backendState.lastError = `${job}: ${errorMessage(err)}`;
  backendState.lastErrorAt = new Date().toISOString();
};

// Runs a job, never concurrently with itself, and records the outcome instead of throwing.
const running = new Set<string>();
const job = (name: string, fn: () => Promise<unknown>) => async (): Promise<void> => {
  if (running.has(name)) {
    log.warn('job.skipped_still_running', { job: name });
    return;
  }
  running.add(name);
  try {
    await fn();
  } catch (err) {
    recordFailure(name, err);
    log.error('job.failed', { job: name, error: errorMessage(err) });
  } finally {
    running.delete(name);
  }
};

const hash = (data: any): string =>
  crypto.createHash('md5').update(JSON.stringify(data)).digest('hex');

/* ======================== HEARTBEAT ======================== */
const heartbeat = job('heartbeat', async () => {
  const currentConfig = readConfig();
  if (!currentConfig) return;

  // Registration failed earlier (e.g. server unreachable at boot): retry here until it succeeds.
  if (!currentConfig.device) {
    await registerDeviceIfNeeded();
    return;
  }

  await apiPost(`api-public/device/heartbeat/${currentConfig.device}`, {
    online: true,
    version: AGENT_VERSION,
  });
  backendState.lastHeartbeatAt = new Date().toISOString();
  recordSuccess();
});

/* ======================== DEVICE INFO UPDATE ======================== */
const updateInformation = job('update-information', async () => {
  const interfaces = await si.networkInterfaces();
  const list = Array.isArray(interfaces) ? interfaces : [interfaces];
  const defaultIF = list.find((i) => i.default && i.mac);
  if (!defaultIF) return;

  const res = await apiGet(`api-public/device/update-info-agent/${defaultIF.mac}`);
  const resultData = res?.data?.result;
  recordSuccess();

  if (!resultData) return;

  const { info, options = {} } = resultData;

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
    lastOfficeScan: Date.now(),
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
    services: services,
  };
};

const inventoryJob = job('inventory', async () => {
  const currentConfig = readConfig();
  if (!currentConfig?.device) return;

  const inventory = await collectInventory();
  const inventoryHash = hash(inventory);
  if (inventoryHash === currentConfig.lastInventoryHash) return;

  const res = await apiPost(`api-public/device/inventory/${currentConfig.device}`, {
    ...inventory,
  });
  recordSuccess();

  if (res?.data?.success) {
    writeConfig({
      lastInventoryHash: inventoryHash,
      lastInventoryAt: Date.now(),
    });

    if ((res.data.hasNewViolations ?? res.data.isViolated) === true) {
      notifyUser('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm');
    }
  }
});

/* ======================== LICENSE ======================== */
const licenseJob = job('license', async () => {
  const currentConfig = readConfig();
  if (!currentConfig?.device) return;

  if (Date.now() - (currentConfig.lastLicenseScan || 0) < 86400000) return;

  const office = await getOfficeProducts();
  const windows = await getWindowsLicense();

  await apiPost(`api-public/device/license/${currentConfig.device}`, {
    office: office,
    windowsKey: windows,
  });
  recordSuccess();

  writeConfig({
    lastLicenseScan: Date.now(),
  });
});

/* ======================== DEVICE REGISTER ======================== */
export const registerDeviceIfNeeded = async (): Promise<void> => {
  const currentConfig = readConfig();
  if (!currentConfig || currentConfig.device) return;

  const inventory = await collectInventory();

  const office = await getOfficeProducts();
  const windows = await getWindowsLicense();

  const payload = {
    ...inventory,
    office,
    windows,
    info: { ...currentConfig, version: AGENT_VERSION },
  };

  const res = await apiPost('api-public/device/create', payload);
  if (!res?.data?.success || !res.data.result?._id) {
    throw new Error(res?.data?.message || 'Server did not accept the device registration');
  }

  writeConfig({
    device: res.data.result._id,
    lastInventoryHash: hash(inventory),
  });
  recordSuccess();
  log.info('device.registered', { device: res.data.result._id });
};

/* ======================== INIT CRON JOBS ======================== */
const tasks: ScheduledTask[] = [];

export const initCronJobs = (): void => {
  tasks.push(cron.schedule('10,40 * * * *', inventoryJob));
  tasks.push(cron.schedule('*/5 * * * *', heartbeat));
  tasks.push(cron.schedule('20 * * * *', licenseJob));
  tasks.push(cron.schedule('*/5 * * * *', updateInformation));
  // Keep the USB access policy fresh so an approve/revoke on the server is enforced within
  // about a minute even without re-plugging the device.
  tasks.push(cron.schedule('* * * * *', job('usb-policy-sync', syncUsbPolicies)));
  // Report in right away instead of waiting up to five minutes after boot.
  void heartbeat();
};

export const stopCronJobs = (): void => {
  tasks.splice(0).forEach((task) => task.stop());
};
