/**
 * OPTIMIZED AGENT BACKGROUND
 * Author: Refactored by ChatGPT
 * Strategy:
 * - Heartbeat (light, frequent)
 * - Inventory (heavy, infrequent, hash diff)
 * - License scan (cached)
 */

const axios = require('axios');
const si = require('systeminformation');
const cron = require('node-cron');
const crypto = require('crypto');
const { exec, execSync } = require('child_process');
const { getInstalledApps } = require('get-installed-apps');

const { readConfig, writeConfig, init } = require('./config');
const { app } = require('./api');

const config = readConfig();
const port = 1234;

/* ======================== API CLIENT ======================== */

const api = axios.create({
  baseURL: config?.server,
  timeout: 15000
});

const post = (url, data) => api.post(url, data).then((res) => console.log(res)).catch((er) => console.log(er));
const get  = (url) => api.get(url).then((res) => console.log(res)).catch((er) => console.log(er));

/* ======================== UTIL ======================== */

const safe = fn => async (...args) => {
  try {
    return await fn(...args);
  } catch (e) {
    console.error(`[${fn.name}]`, e.message);
    return null;
  }
};

const hash = (data) =>
  crypto.createHash('md5').update(JSON.stringify(data)).digest('hex');

const runCmd = (cmd, timeout = 7000) =>
  new Promise(resolve => {
    exec(cmd, { timeout }, (err, stdout) => {
      resolve(err ? null : stdout);
    });
  });

/* ======================== HEARTBEAT ======================== */

const heartbeat = safe(async () => {
  if (!config.device) return;

  await post(`api-public/device/status/${config.device}`, {
    info: config,
    online: true,
  });
});

/* ======================== DEVICE INFO UPDATE ======================== */

const updateInformation = safe(async () => {
  const interfaces = await si.networkInterfaces();

  const defaultIF = interfaces.find(i => i.default && i.mac);
  if (!defaultIF) return;

  const res = await get(`api-public/device/update-info-agent/${defaultIF.mac}`);
  const info = res?.data?.result?.info;

  if (!info) return;

  writeConfig({
    username: info.username,
    factory: info.factory?._id,
    part: info.part?._id
  });
});

/* ======================== INVENTORY ======================== */

const SI_OBJECT = {
  cpu: '*',
  cpuCache: '*',
  currentLoad: '*',
  mem: '*',
  memLayout: '*',
  graphics: 'controllers, displays',
  battery: '*',
  osInfo: '*',
  uuid: '*',
  versions: '*',
  diskLayout: '*',
  fsSize: '*',
  networkInterfaces: '*',
  networkStats: '*',
  networkGatewayDefault: '*',
  networkInterfaceDefault: '*',
  wifiNetworks: '*',
  system: '*',
  bios: '*',
  baseboard: '*',
  chassis: '*',
  audio: '*',
  bluetoothDevices: '*',
  printer: '*',
  usb: '*',
  time: '*',
};

const collectInventory = async () => {
  const system = await si.get(SI_OBJECT);
  const apps = await getInstalledApps();

  return {
    ...system,
    program: apps
  };
};

const inventoryJob = safe(async () => {
  const inventory = await collectInventory();
  if (!inventory) return;

  const inventoryHash = hash(inventory);
  if (inventoryHash === config.lastInventoryHash) return;

  await post('api-public/device/create', {
    info: config,
    ...inventory
  });

  writeConfig({
    lastInventoryHash: inventoryHash,
    lastInventoryAt: Date.now()
  });
});

/* ======================== LICENSE ======================== */

const osppPaths = [
  `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
  `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];

const parseOfficeInfo = (output) => {
  const products = [];
  const blocks = output.split(/---------------------------------------/g);

  blocks.forEach(block => {
    const name = block.match(/LICENSE NAME:\s*(.*)/i);
    const key = block.match(/Last 5 characters of installed product key:\s*([A-Z0-9]+)/i);

    if (name) {
      products.push({
        productName: name[1].trim(),
        last5Key: key ? key[1] : null
      });
    }
  });

  return products;
};

const getOfficeProducts = async () => {
  if (Date.now() - (config.lastOfficeScan || 0) < 86400000)
    return config.officeCache || [];

  let result = [];
  for (const path of osppPaths) {
    const out = await runCmd(`cscript //nologo ${path} /dstatus`);
    if (out) result.push(...parseOfficeInfo(out));
  }

  writeConfig({
    officeCache: result,
    lastOfficeScan: Date.now()
  });

  return result;
};

const getWindowsLicense = () => {
  try {
    const output = execSync(
      `cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv`,
      { encoding: 'utf8' }
    );
    return output;
  } catch {
    return null;
  }
};

const licenseJob = safe(async () => {
  if (Date.now() - (config.lastLicenseScan || 0) < 86400000) return;

  const office = await getOfficeProducts();
  const windows = getWindowsLicense();

  await post('api-public/device/create', {
    info: config,
    office: office,
    windowsKey: windows
  });

  writeConfig({
    lastLicenseScan: Date.now()
  });
});

/* ======================== DEVICE REGISTER ======================== */

const registerDevice = safe(async () => {
  const inventory = await collectInventory();
  if (!inventory) return;

  const office = await getOfficeProducts();
  const windows = getWindowsLicense();

  const payload = {
    ...inventory,
    office,
    windows,
    info: config
  };

  const res = await post('api-public/device/create', payload);
  if (!res?.data?.success) return;

  writeConfig({
    device: res.data.result._id,
    lastInventoryHash: hash(inventory)
  });
});

/* ======================== CRON ======================== */

cron.schedule('*/5 * * * *', heartbeat);        // 5 phút
cron.schedule('0,30 * * * *', inventoryJob);    // 30 phút
cron.schedule('0 * * * *', licenseJob);         // 1 giờ
cron.schedule('0 * * * *', updateInformation);  // 1 giờ

/* ======================== START ======================== */

app.listen(port, async () => {
  init();

  if (!config.device) {
    await registerDevice();
  }
  console.log(`Agent running at http://localhost:${port}`);
});
