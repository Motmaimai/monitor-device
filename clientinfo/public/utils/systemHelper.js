const { exec, execSync } = require('child_process');
const { readConfig, writeConfig } = require('../config');

const SYSTEM_OBJECT = {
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

const OFFICE_PATHS = [
  `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office15\\ospp.vbs"`,
  `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];

const runCmd = (cmd, timeout = 7000) =>
  new Promise(resolve => {
    exec(cmd, { timeout }, (err, stdout) => {
      resolve(err ? null : stdout);
    });
  });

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
    return currentConfig.officeCache || [];

  let result = [];
  for (const path of OFFICE_PATHS) {
    const out = await runCmd(`cscript //nologo ${path} /dstatus`);
    if (out) result.push(...parseOfficeInfo(out));
  }

  writeConfig({
    officeCache: result,
    lastOfficeScan: Date.now()
  });

  return result;
};

const getWindowsLicense = async () => {
  try {
    const output = await runCmd(
      `cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv`,
      7000
    );
    return output;
  } catch {
    return null;
  }
};

module.exports = {
  SYSTEM_OBJECT,
  getOfficeProducts,
  getWindowsLicense
};