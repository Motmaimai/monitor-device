const fs = require('fs');
const path = require('path');
const { XMLParser, XMLBuilder } = require('fast-xml-parser');
const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps');
const express = require('express');
const cors = require('cors');
const app = express();
const notifier = require("node-notifier");
const axios = require('axios');
const { writeConfig, readConfig } = require('./config');
const { exec, execSync, spawnSync } = require("child_process");

app.use(cors());

const paths = [
  `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office15\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office14\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office12\\ospp.vbs"`,
  `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];

const obj = {
  cpu: '*',
  cpuCache: '*',
  mem: '*',
  memLayout: '*',
  graphics: 'controllers, displays',
  battery: '*',
  osInfo: '*',
  uuid: '*',
  versions: '*',
  diskLayout: '*',
  networkInterfaces: '*',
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
  usb: '*'
}

const XML_FILE = "./applocker.xml"; // File XML gốc
const OUTPUT_FILE = "./block.xml";

const SEARCH_PATHS = [
  "C:\\Program Files",
  "C:\\Program Files (x86)",
  `C:\\Users\\${process.env.USERNAME}\\AppData\\Local`
];

const HIVE = 'HKCU';
const REGISTRY_SETTING_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SETTING_VALUE = 'NoControlPanel';
const REGISTRY_USBSTOR_KEY = "HKLM\\System\\CurrentControlSet\\Services\\USBSTOR";
const REGISTRY_INSTALL_KEY = "HKLM\\Software\\Policies\\Microsoft\\Windows\\Installer";

const BLOCK_TASKMGR_PATTERN = "taskmgr.exe";

const BLOCK_PATTERNS = [
  "setup",
  "install",
  "installer",
  "patch",
  "keygen",
  "crack",
  "update",
  "msiexec",
];

const showWinNotification = (message) => {
  notifier.notify({
    title: "Cảnh báo phần mềm vi phạm",
    message: message,
    icon: path.join(__dirname, 'logo192.png'),
    sound: true,
    wait: false,
    timeout: 5,
  });
}
const handleGetApi = (url) => {
    const config = readConfig();
    return axios.get(`${config?.server}/${url}`);
}

const handlePostApi = (url, data = null) => {
    const config = readConfig();
    return axios.post(`${config?.server}/${url}`, data);
}

// Middleware to parse JSON request bodies
app.use(express.json());

// Define a basic routeA
app.get('/ping', (req, res) => {
    res.send('Hello from your REST API!');
});

app.get('/config', (req, res) => {
    const config = readConfig();
    res.status(200).json({
        result : config
    });
})

app.post('/status-device', (req, res) => {
  const config = readConfig();
  
  if(config?.device){
    handlePostApi(`api-public/device/status/${config.device}`, { online: true }).then((response) => {
      res.status(200).json({
          result : 'Device update status success !!',
          success: true,
          message: 'Device update status success !!',
      });
    }).catch((error) => {
      res.status(500).json({
          result : 'Device update status fail !!',
          success: false,
          message: 'Device update status fail !!',
      });
    });
  }else{
    res.status(500).json({
      result : 'Device update status fail !!',
      success: false,
      message: 'Device update status fail !!',
    });
  }
})

app.post('/information', (req, res) => {
    const config = readConfig();
    let info = {
        ...config,
        ...req.body
    }
    writeConfig(info);
    si.get(obj)
    .then(system => {
        getInstalledApps().then(apps => {
            getOfficeProducts().then(office => {
                let device = {
                    ...system,
                    program: apps,
                    info: info,
                    office: office,
                    windowsKey: cleanSlmgrJson(getSlmgrInfo())
                }
                
                handlePostApi('api-public/device/create', device).then((response) => {
                    if (response.data.success) {
                        let history = {
                            ...device,
                            device: response.data.result._id
                        }
                        writeConfig({
                            device: response.data.result._id
                        });
                        
                        handlePostApi('api-public/device-history/create', history).then((response) => {
                            res.status(200).json({
                                result : 'Update history success !!',
                                success: true,
                                message: 'Update history success !!',
                            });
                        }).catch((error) => {
                            res.status(500).json({
                                result : 'Update history fail !!',
                                success: false,
                                message: 'Update history fail !!',
                            });
                        });
                        
                    }
                }).catch((error) => {
                  console.log(error);
                  
                    res.status(500).json({
                        result : 'Update information fail !!',
                        success: false,
                        message: 'Update information fail !!',
                    });
                });
            });
        })
    })
});

app.get('/factory', (req, res) => {
    handleGetApi('api-public/factory/listAll').then((response) => {
        const result = response.data.result;
        res.status(200).json({
            result : result,
            success: true,
            message: 'Required factory info success !',
        });
    })
});

app.get('/part', (req, res) => {
    handleGetApi('api-public/part/listAll').then((response) => {
        const result = response.data.result;
         res.status(200).json({
            result : result
        });
    })
});

app.post('/system', (req, res) => {
    const obj = req.body;
    si.get(obj)
    .then(system => {
        res.status(200).json({
            result : system
        });
    })
});

app.get('/systeminformation', (req, res) => {
    si.get(obj)
    .then(system => {
        res.status(200).json({
            result : system
        });
    })
});

app.get('/installed-apps', (req, res) => {
    getInstalledApps().then(apps => {
        res.status(200).json({
            result : apps
        });
    });
});

app.get('/tracking', (req, res) => {
    let config = readConfig();
    si.get(obj)
    .then(system => {
         getInstalledApps().then(apps => {
            getOfficeProducts().then(office => {
                let info = {
                    ...system,
                    program     :   apps,
                    info        :   config,
                    office      :   office,
                    windowsKey  :   cleanSlmgrJson(getSlmgrInfo())
                }
                res.status(200).json({
                    result : info
                });
            });
        });
        
    })
})

app.post('/hook/violation', (req, res) => {
  try {
    const { message } = req.body;
    console.log("⚠️ Nhận cảnh báo từ server:", message);
    showWinNotification(message);
    // blockApplication(message, SEARCH_PATHS)
    res.status(200).json({ 
      status: "success",
      message: "Violation devices success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Violation devices fall !" 
    });
  }
});

app.post('/hook/unblock-application', (req, res) => {
  try {
    unblockApplication();
    res.status(200).json({ 
      status: "success",
      message: "Unblock application success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unblock application fall !" 
    });
  }
});

app.post('/hook/block-setting', (req, res) => {
  try {
    lockSetting();
    res.status(200).json({ 
      status: "success",
      message: "Lock settings success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Lock settings fall !" 
    });
  }
});

app.post('/hook/unblock-setting', (req, res) => {
  try {
    unlockSetting();
    res.status(200).json({ 
      status: "success",
      message: "Unblock settings success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unblock settings fall !" 
    });
  }
});

app.post('/hook/block-usbstor', (req, res) => {
  try {
    lockUSB();
    res.status(200).json({ 
      status: "success",
      message: "Lock usbstor success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Lock usbstor fall !" 
    });
  }
});

app.post('/hook/unblock-usbstor', (req, res) => {
  try { 
    unlockUSB();
    res.status(200).json({ 
      status: "success",
      message: "Unlock usbstor success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unlock usbstor fall !" 
    });
  }
});

app.post('/hook/block-install', async (req, res) => {
  try { 
    await disableInstallBlock();
    res.status(200).json({ 
      status: "success",
      message: "Unlock install success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unlock install fall !" 
    });
  }
});

app.post('/hook/unblock-install', async (req, res) => {
  try { 
    await enableInstallBlock();
    res.status(200).json({ 
      status: "success",
      message: "Unlock install success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unlock install fall !" 
    });
  }
});

app.post('/hook/block-task-manager', async (req, res) => {
  try { 
    await startBlockTaskManager();
    res.status(200).json({ 
      status: "success",
      message: "Unlock task manager success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unlock task manager fall !" 
    });
  }
});

app.post('/hook/unblock-task-manager', async (req, res) => {
  try { 
    await stopBlockTaskManager();
    res.status(200).json({ 
      status: "success",
      message: "Unlock task manager success !" 
    });
  } catch (error) {
    res.status(500).json({ 
      status: "error",
      message: "Unlock task manager fall !" 
    });
  }
});


const parseOfficeInfo = (output) => {
  const products = [];
  
  const blocks = output.split(/---------------------------------------/g);
  
  blocks.forEach(block => {
    const nameMatch = block.match(/LICENSE NAME:\s*(.*)/i);
    const keyMatch = block.match(/Last 5 characters of installed product key:\s*([A-Z0-9]+)/i);

    if (nameMatch) {
      products.push({
        productName: nameMatch[1].trim(),   // Office16Standard, Office16ProPlus...
        last5Key: keyMatch ? keyMatch[1] : null
      });
    }
  });

  return products;
}

const getOfficeProducts = () => {
  return new Promise(resolve => {
    let result = [];

    let pending = paths.length;
    paths.forEach(path => {
      exec(`cscript //nologo ${path} /dstatus`, (err, stdout) => {
        pending--;

        if (!err && stdout) {
          const products = parseOfficeInfo(stdout);
          result = result.concat(products);
        }

        if (pending === 0) {
          resolve(result);
        }
      });
    });
  });
}

const getSlmgrInfo = () => {
  try {
    // Chạy slmgr /dlv
    const output = execSync(
      `cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv`,
      { encoding: "utf8" }
    );

    return parseSlmgrOutput(output);

  } catch (err) {
    console.error("Error:", err.message);
    return null;
  }
}

// =============== PARSE FUNCTION ===============
const parseSlmgrOutput = (text) => {
  const lines = text.split(/\r?\n/);

  const json = {};

  lines.forEach(line => {
    // Format: Key: Value
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (match) {
      const key = match[1].trim().replace(" ").replace(" ").replace(" ");
      const value = match[2].trim();
      json[key] = value;
    }
  });

  return json;
}

const cleanSlmgrJson = (rawJson) => {
  const mapKeys = {
    "Software licensing service version": "serviceVersion",
    "Name": "name",
    "Description": "description",
    "Activation ID": "activationId",
    "Application ID": "applicationId",
    "Extended PID": "extendedPid",
    "Product Key Channel": "productKeyChannel",
    "Installation ID": "installationId",
    "Use License URL": "licenseUrl",
    "Validation URL": "validationUrl",
    "Partial Product Key": "keyLast5",
    "License Status": "licenseStatus",
    "Remaining Windows rearm count": "windowsRearm",
    "Remaining SKU rearm count": "skuRearm",
    "Trusted time": "trustedTime"
  };

  const cleaned = {};

  for (const uglyKey in rawJson) {
    // 1. Remove 'undefined'
    const prettyKey = uglyKey.replace(/undefined/g, "").trim();

    if (mapKeys[prettyKey]) {
      cleaned[mapKeys[prettyKey]] = rawJson[uglyKey];
    } else {
      // fallback if key not mapped
      const shortKey = prettyKey
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");

      cleaned[shortKey] = rawJson[uglyKey];
    }
  }

  return cleaned;
}


const findExe = (appName, paths) => {
  for (let base of paths) {
    const result = searchFolder(base, appName);
    if (result) return result;
  }
  return null;
}

const searchFolder = (folder, appName) => {
  try {
    const files = fs.readdirSync(folder);
    for (let file of files) {
      const fullPath = path.join(folder, file);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        const found = searchFolder(fullPath, appName);
        if (found) return found;
      } else if (stat.isFile() && file.endsWith('.exe')) {
        const regex = new RegExp(appName.toLowerCase(), "i");
        
        if(regex.test(file.toLowerCase())){
          return fullPath;
        }
      }
    }
  } catch (err) {
    // Bỏ qua folder không truy cập được
  }
  return null;
}

async function updateXmlExePath(exePath) {

  console.log("✅ Tìm thấy exe:", exePath);

  const parser = new XMLParser({ ignoreAttributes: false });
  const builder = new XMLBuilder({ format: true, ignoreAttributes: false });

  const xmlData = fs.readFileSync(XML_FILE, "utf8");
  const json = parser.parse(xmlData);

  // Escape lại path cho XML
  const xmlPath = exePath.replace(/\\/g, "\\\\");

  // Update rule path
  json.AppLockerPolicy.RuleCollection.FilePathRule.Conditions.FilePathCondition["@_Path"] = xmlPath;

  const newXml = builder.build(json);

  fs.writeFileSync(OUTPUT_FILE, newXml, "utf8");

  console.log("✅ Đã cập nhật XML:");
}

const blockApplication =  async (appName, searchPath) => {
  try {
    const exePath = findExe(appName, searchPath);
    
    await updateXmlExePath(exePath);

    exec('powershell -Command "Set-AppLockerPolicy -XMLPolicy block.xml"',
    { shell: true },
    (err, stdout, stderr) => {
      if(!err){
        showWinNotification(`Hệ thống đã khóa truy vập ứng dụng ${appName}`)
      }
      console.log({ err, stdout, stderr });
    });

  } catch (err) {
    console.error("❌ ERROR:", err);
  }
}

const unblockApplication =  async (appName, searchPath) => {
  try {
    exec('powershell -Command "Set-AppLockerPolicy -XMLPolicy unblock.xml"',
    { shell: true },
    (err, stdout, stderr) => {
        console.log({ err, stdout, stderr });
    });

  } catch (err) {
    console.error("❌ ERROR:", err);
  }
}

function runReg(args) {
  const r = spawnSync(
    'reg',
    args,
    {
      shell: false,
      windowsHide: true,
      stdio: 'inherit'
    }
  );

  if (r.error) {
    throw r.error;
  }
}

function valueExists() {
  const r = spawnSync(
    'reg',
    ['query', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE],
    { shell: false }
  );

  return r.status === 0;
}

function lockSetting() {
  console.log(valueExists()
    ? 'ℹ NoControlPanel đã tồn tại → update'
    : '⚠ Chưa có NoControlPanel → tạo mới');

  runReg(['add', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/f']);
  runReg(['add', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE, '/t', 'REG_DWORD', '/d', '1', '/f']);

  console.log('✅ Đã KHÓA Settings & Control Panel');
}

function unlockSetting() {
  if (!valueExists()) {
    console.log('ℹ Không có khóa để gỡ – Settings đã mở sẵn');
    return;
  }

  runReg(['delete', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE, '/f']);
  console.log('✅ Đã MỞ khóa Settings & Control Panel');
}

function lockUSB() {
  console.log('🔒 Đang khóa USB...');
  runReg(['add', REGISTRY_USBSTOR_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
  console.log('✅ USB Storage đã bị KHÓA');
}

function unlockUSB() {
  console.log('🔓 Đang mở USB...');
  runReg(['add', REGISTRY_USBSTOR_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
  console.log('✅ USB Storage đã được MỞ');
}


async function blockMSI() {
  runReg(["add", REGISTRY_INSTALL_KEY, "/f"]);

  runReg([
    "add",
    REGISTRY_INSTALL_KEY,
    "/v",
    "DisableMSI",
    "/t",
    "REG_DWORD",
    "/d",
    "2",
    "/f",
  ]);

  console.log("✅ MSI INSTALL BLOCKED");
}

let watcher = null;

async function unblockMSI() {
  runReg([
    "delete",
    REGISTRY_INSTALL_KEY,
    "/v",
    "DisableMSI",
    "/f",
  ]);

  console.log("✅ MSI INSTALL UNBLOCKED");
}

function scanProcesses() {
  exec("tasklist", (err, stdout) => {
    if (err) return;

    stdout.split("\n").forEach((row) => {
      const proc = row.split(/\s+/)[0]?.toLowerCase();
      if (!proc) return;

      if (BLOCK_PATTERNS.some(k => proc.includes(k))) {
        exec(`taskkill /F /IM "${proc}"`, () => {});
        console.log(`🔥 BLOCKED: ${proc}`);
      }
    });
  });
}

async function startExeBlocker() {
  if (watcher) return;

  console.log("▶ EXE BLOCKER ENABLED");
  watcher = setInterval(scanProcesses, 1500);
}

async function stopExeBlocker() {
  if (!watcher) return;

  clearInterval(watcher);
  watcher = null;

  console.log("⏹ EXE BLOCKER STOPPED");
}

async function enableInstallBlock() {
  console.log("\n🚫 BLOCK INSTALL ENABLE");

  await blockMSI();
  await startExeBlocker();

  console.log("✅ INSTALL BLOCK ACTIVE");
}


async function disableInstallBlock() {
  console.log("\n♻ UNBLOCK INSTALL");

  await unblockMSI();
  await stopExeBlocker();

  console.log("✅ INSTALL BLOCK DISABLED");
}

let taskmgrWatcher = null;

function scanTaskManager() {
  exec(`tasklist /FI "IMAGENAME eq ${BLOCK_TASKMGR_PATTERN}"`, (err, stdout) => {
    if (!stdout || !stdout.toLowerCase().includes("taskmgr.exe")) return;

    exec(`taskkill /F /IM "${BLOCK_TASKMGR_PATTERN}"`, () => {});
    console.log("⛔ TASK MANAGER KILLED");
  });
}

async function startBlockTaskManager() {
  if (taskmgrWatcher) return;

  taskmgrWatcher = setInterval(scanTaskManager, 800);
  console.log("▶ TASK MANAGER BLOCK ENABLED");
}

async function stopBlockTaskManager() {
  if (!taskmgrWatcher) return;

  clearInterval(taskmgrWatcher);
  taskmgrWatcher = null;

  console.log("⏹ TASK MANAGER BLOCK DISABLED");
}
// Start the server
module.exports = { 
    app
}