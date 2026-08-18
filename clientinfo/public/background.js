const axios = require('axios');
const si = require('systeminformation');
const cron = require('node-cron');
const crypto = require('crypto');
const { exec, execSync } = require('child_process');
const { getInstalledApps } = require('get-installed-apps');
const notifier = require('node-notifier');
const path = require('path');

const { readConfig, writeConfig, init } = require('./config');
const { app } = require('./api');

const config = readConfig();
const port = 54321;

/* ======================== API CLIENT ======================== */

const api = axios.create({
  baseURL: config?.server,
  timeout: 15000
});

const post = (url, data) => api.post(url, data);
const get  = (url) => api.get(url);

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

const showWinNotification = (message) => {
  notifier.notify({
    title: 'Cảnh báo phần mềm vi phạm',
    message,
    icon: path.join(__dirname, 'logo192.png'),
    sound: true,
    timeout: 5
  });
};
/* ======================== HEARTBEAT ======================== */

const heartbeat = safe(async () => {
  const currentConfig = readConfig();
  if (!currentConfig.device) return;

  await post(`api-public/device/heartbeat/${currentConfig.device}`, {
    online: true,
  });
});

const lockNetwork = () => {
  try {
    const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Disable-NetAdapter -Confirm:$false";
    execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
    console.log('[Security] Phát hiện phần mềm vi phạm. Đã tự động khóa mạng thành công!');
  } catch (e) {
    console.error('[lockNetwork error]', e.message);
  }
};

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
  time: '*'
};

const collectInventory = async () => {
  const system = await si.get(SI_OBJECT);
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
  if (!currentConfig.device) return;
  
  const inventory = await collectInventory();
  if (!inventory) return;

  const inventoryHash = hash(inventory);
  // (Tùy chọn) Nếu muốn mỗi lần quét đều check hoặc giữ logic hash thay đổi mới gửi
  // Nếu bro muốn cứ 5p check 1 lần sát với thay đổi phần mềm thì giữ nguyên logic hash:
  if (inventoryHash === currentConfig.lastInventoryHash) {
    // Dù hash không đổi, nếu muốn chắc chắn server trả về trạng thái, có thể gọi API riêng hoặc giữ nguyên. 
    // Thông thường giữ nguyên để tối ưu request.
    return;
  }

  // Gọi API inventoryDevice (endpoint PUT/POST tùy route của bro, giả sử là api-public/device/inventory/:id)
  const res = await post(`api-public/device/inventory/${currentConfig.device}`, {
    ...inventory
  });

  if (res && res.data && res.data.success) {
    // Cập nhật lại config hash
    writeConfig({
      lastInventoryHash: inventoryHash,
      lastInventoryAt: Date.now()
    });

    // Lắng nghe kết quả trả về từ Server xem có bị vi phạm phần mềm không
    if (res.data.isViolated === true) {
      console.warn('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm:', res.data.violatedList);
      lockNetwork();
      showWinNotification('[Warning] Server báo cáo thiết bị chứa phần mềm vi phạm');
    }
  }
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
  const currentConfig = readConfig();

  if (Date.now() - (currentConfig.lastOfficeScan || 0) < 86400000)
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
  const currentConfig = readConfig();

  if (Date.now() - (currentConfig.lastLicenseScan || 0) < 86400000) return;

  const office = await getOfficeProducts();
  const windows = getWindowsLicense();

  await post(`api-public/device/license/${currentConfig.device}`, {
    office: office,
    windowsKey: windows
  });

  writeConfig({
    lastLicenseScan: Date.now()
  });
});

/* ======================== DEVICE REGISTER ======================== */

const registerDevice = safe(async () => {
  const currentConfig = readConfig();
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

  const res = await post('api-public/device/create', payload);
  if (!res?.data?.success) return;

  writeConfig({
    device: res.data.result._id,
    lastInventoryHash: hash(inventory)
  });
});

/* ======================== CRON ======================== */

cron.schedule('10,40 * * * *', inventoryJob);  
cron.schedule('*/5 * * * *', heartbeat);    
cron.schedule('20 * * * *', licenseJob);    

cron.schedule('*/5 * * * *', updateInformation); 

/* ======================== START ======================== */

app.listen(port, async () => {
  init();

  if (!config.device) {
    await registerDevice();
  }
  console.log(`Agent running at http://localhost:${port}`);
});
