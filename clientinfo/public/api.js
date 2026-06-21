/**
 * CLEAN & OPTIMIZED API
 * Logic unchanged – structure improved
 */

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const notifier = require('node-notifier');
const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps');
const { exec, execSync, spawnSync, spawn } = require('child_process');
const { readConfig, writeConfig } = require('./config');

const app = express();
app.use(cors());
app.use(express.json());

/* ======================== CONSTANTS ======================== */

const OFFICE_PATHS = [
  `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office15\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office14\\ospp.vbs"`,
  `"C:\\Program Files\\Microsoft Office\\Office12\\ospp.vbs"`,
  `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];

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
  time: '*',
};

const HIVE = 'HKCU';
const REGISTRY_SETTING_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SETTING_VALUE = 'NoControlPanel';
const REGISTRY_USBSTOR_KEY = 'HKLM\\System\\CurrentControlSet\\Services\\USBSTOR';
const REGISTRY_INSTALL_KEY = 'HKLM\\Software\\Policies\\Microsoft\\Windows\\Installer';

const BLOCK_TASKMGR_PATTERN = 'taskmgr.exe';

const BLOCK_PATTERNS = [
  'setup',
  'install',
  'installer',
  'patch',
  'keygen',
  'crack',
  'update',
  'msiexec'
];

/* ======================== API HELPERS ======================== */

const apiGet = (url) => {
  const config = readConfig();
  return axios.get(`${config?.server}/${url}`);
};

const apiPost = (url, data) => {
  const config = readConfig();
  return axios.post(`${config?.server}/${url}`, data);
};

/* ======================== NOTIFICATION ======================== */

const showWinNotification = (message) => {
  notifier.notify({
    title: 'Cảnh báo phần mềm vi phạm',
    message,
    icon: path.join(__dirname, 'logo192.png'),
    sound: true,
    timeout: 5
  });
};

/* ======================== ROUTES ======================== */

app.get('/ping', (_, res) => {
  try {
    return res.status(200).json({
      success: true,
      message: 'Hello from your REST API!',
    });
  } catch (error) {
    // Log lỗi để debug phía server
    console.error("API Error:", error.message);

    // Trả về response lỗi theo format yêu cầu
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error.response?.data || error.message, // Lấy chi tiết lỗi từ axios nếu có
    });
  }

});

app.get('/config', (_, res) => {
  const data = readConfig();
  
  if (!data) {
    // Dùng return để dừng hàm ngay lập tức
    return res.status(404).json({ success: false, message: "Config not found" });
  }

  // Code ở đây chỉ chạy nếu điều kiện trên không thỏa mãn
  return res.status(200).json({ success: true, result: data });
});

app.post('/information', async (req, res) => {
  try {
    const info = { ...readConfig(), ...req.body };
    writeConfig(info);

    const system = await si.get(SYSTEM_OBJECT);
    const apps = await getInstalledApps();
    const office = await getOfficeProducts();

    const devicePayload = {
      ...system,
      program: apps,
      info,
      office,
      windowsKey: cleanSlmgrJson(getSlmgrInfo())
    };

    const response = await apiPost('api-public/device/create', devicePayload);
    if (!response.data.success) throw new Error();

    writeConfig({ device: response.data.result._id });

    return res.status(200).json({ success: true, message: "Update informaiton success !!" });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/factory', async (_, res) => {
  try {
    const { data } = await apiGet('api-public/factory/listAll');
    
    return res.status(200).json({ 
      success: true, 
      result: data.result 
    });
  } catch (error) {
    // Log lỗi để kiểm tra trong console
    console.error("Error fetching factory list:", error.message);
    
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error.response?.data || error.message,
    });
  }
});

app.get('/part', async (_, res) => {
  try {
    const { data } = await apiGet('api-public/part/listAll');
    
    return res.status(200).json({ 
      success: true, 
      result: data.result 
    });
  } catch (error) {
    console.error("Error fetching part list:", error.message);
    
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error.response?.data || error.message,
    });
  }
});

app.post('/system', async (req, res) => {
  try {
    const obj = req.body;
    const system = await si.get(obj);
    
    // Trả về kết quả thành công theo chuẩn format
    return res.status(200).json({
      success: true,
      result: system,
      message: 'Get system information success'
    });
  } catch (error) {
    console.error("Error getting system info:", error.message);
    
    // Trả về lỗi theo chuẩn format
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
});

app.get('/systeminformation', async (_, res) => {
  try {
    const system = await si.get(SYSTEM_OBJECT);
    
    return res.status(200).json({
      success: true,
      result: system,
      message: 'Get system information success'
    });
  } catch (error) {
    console.error("Error fetching system information:", error.message);
    
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
});

app.get('/installed-apps', async (_, res) => {
  try {
    const apps = await getInstalledApps();
    
    return res.status(200).json({
      success: true,
      result: apps,
      message: 'Get installed apps success'
    });
  } catch (error) {
    console.error("Error fetching installed apps:", error.message);
    
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
});

app.get('/tracking', async (_, res) => {
  try {
    const config = readConfig();
    const system = await si.get(SYSTEM_OBJECT);
    const apps = await getInstalledApps();
    const office = await getOfficeProducts();
    const slmgrInfo = getSlmgrInfo();

    return res.status(200).json({
      success: true,
      result: {
        ...system,
        program: apps,
        info: config,
        office,
        windowsKey: cleanSlmgrJson(slmgrInfo)
      },
      message: 'Get tracking information success'
    });
  } catch (error) {
    console.error("Error in /tracking route:", error.message);
    
    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to retrieve tracking data: ' + error.message,
      error: error,
    });
  }
});
/* ======================== HOOKS ======================== */

app.post('/hook/violation', (req, res) => {
  try {
    const { message } = req.body;
    
    // Kiểm tra xem message có tồn tại không
    if (!message) {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Message is required',
        error: 'Invalid request body'
      });
    }

    showWinNotification(message);

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/violation:", error.message);
    
    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to show notification: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/block-setting', (_, res) => {
  try {
    // Thực hiện logic khóa cài đặt
    lockSetting();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/block-setting:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to block setting: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/unblock-setting', (_, res) => {
  try {
    // Thực hiện logic mở khóa cài đặt
    unlockSetting();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/unblock-setting:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to unblock setting: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/block-usbstor', (_, res) => {
  try {
    // Thực hiện logic khóa cổng USB
    lockUSB();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/block-usbstor:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to block USB storage: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/unblock-usbstor', (_, res) => {
  try {
    // Thực hiện logic mở khóa cổng USB
    unlockUSB();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/unblock-usbstor:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to unblock USB storage: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/block-install', async (_, res) => {
  try {
    // Thực hiện logic chặn cài đặt ứng dụng
    await enableInstallBlock();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/block-install:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to block installation: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/unblock-install', async (_, res) => {
  try {
    // Thực hiện logic bỏ chặn cài đặt ứng dụng
    await disableInstallBlock();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/unblock-install:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to unblock installation: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/block-task-manager', async (_, res) => {
  try {
    // Thực hiện logic chặn Task Manager
    await startBlockTaskManager();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/block-task-manager:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to block Task Manager: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/unblock-task-manager', async (_, res) => {
  try {
    // Thực hiện logic bỏ chặn Task Manager
    await stopBlockTaskManager();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  } catch (error) {
    console.error("Error in /hook/unblock-task-manager:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Failed to unblock Task Manager: ' + error.message,
      error: error,
    });
  }
});

app.post('/hook/exec-cmd', async (req, res) => {
  const { cmd, cwd, timeout } = req.body;

  // Validate đầu vào
  if (!cmd) {
    return res.status(400).json({
      success: false,
      result: null,
      message: "cmd is required",
      error: "Validation failed"
    });
  }

  try {
    const result = await executeCmd({ cmd, cwd, timeout });

    return res.status(200).json({
      success: true,
      result: result,
      message: 'Command executed successfully'
    });
  } catch (error) {
    console.error("Error executing command:", error.message);

    return res.status(500).json({
      success: false,
      result: null,
      message: 'Command execution failed: ' + error.message,
      error: error,
    });
  }
});

/* ======================== EXEC CMD ======================== */

function executeCmd({ cmd, cwd, timeout = 20000 }) {
  return new Promise((resolve, reject) => {
    if (isBlockedCommand(cmd)) {
      return reject(new Error("Command is not allowed"));
    }

    const child = spawn("cmd.exe", ["/c", cmd], {
      cwd: cwd || process.cwd(),
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Command timeout"));
    }, timeout);

    child.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    child.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({
        stdout,
        stderr,
        exitCode: code,
      });
    });

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function isBlockedCommand(cmd) {
  const blacklist = [
    "format",
    "shutdown",
    "reboot",
    "rm ",
    "del /f",
    "poweroff",
  ];
  return blacklist.some((c) => cmd.toLowerCase().includes(c));
}

/* ======================== LICENSE ======================== */

const parseOfficeInfo = (output) => {
  return output
    .split(/---------------------------------------/g)
    .map(block => {
      const name = block.match(/LICENSE NAME:\s*(.*)/i);
      const key = block.match(/Last 5 characters of installed product key:\s*([A-Z0-9]+)/i);
      return name ? { productName: name[1].trim(), last5Key: key?.[1] || null } : null;
    })
    .filter(Boolean);
};

const getOfficeProducts = () =>
  Promise.all(
    OFFICE_PATHS.map(p =>
      new Promise(resolve => {
        exec(`cscript //nologo ${p} /dstatus`, (e, out) =>
          resolve(out ? parseOfficeInfo(out) : [])
        );
      })
    )
  ).then(r => r.flat());

const getSlmgrInfo = () => {
  try {
    return parseSlmgrOutput(
      execSync('cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv', { encoding: 'utf8' })
    );
  } catch {
    return null;
  }
};

const parseSlmgrOutput = (text) =>
  text.split(/\r?\n/).reduce((a, l) => {
    const m = l.match(/^([^:]+):\s*(.*)$/);
    if (m) a[m[1].trim()] = m[2].trim();
    return a;
  }, {});

const cleanSlmgrJson = (raw) => {
  if (!raw) return {};
  const map = {
    'Software licensing service version': 'serviceVersion',
    Name: 'name',
    Description: 'description',
    'Partial Product Key': 'keyLast5',
    'License Status': 'licenseStatus'
  };

  return Object.entries(raw).reduce((a, [k, v]) => {
    const key = map[k] || k.toLowerCase().replace(/\W+/g, '_');
    a[key] = v;
    return a;
  }, {});
};

/* ======================== SYSTEM CONTROL ======================== */

function runReg(args) {
  spawnSync('reg', args, { windowsHide: true, stdio: 'inherit' });
}

function lockSetting() {
  runReg(['add', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/f']);
  runReg(['add', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE, '/t', 'REG_DWORD', '/d', '1', '/f']);
}

function unlockSetting() {
  runReg(['delete', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE, '/f']);
}

function lockUSB() {
  runReg(['add', REGISTRY_USBSTOR_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
}

function unlockUSB() {
  runReg(['add', REGISTRY_USBSTOR_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
}

/* ======================== INSTALL BLOCK ======================== */

let exeWatcher = null;

function scanProcesses() {
  exec('tasklist', (_, stdout) => {
    stdout.split('\n').forEach(row => {
      const proc = row.split(/\s+/)[0]?.toLowerCase();
      if (BLOCK_PATTERNS.some(p => proc?.includes(p))) {
        exec(`taskkill /F /IM "${proc}"`);
      }
    });
  });
}

async function enableInstallBlock() {
  runReg(['add', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/t', 'REG_DWORD', '/d', '2', '/f']);
  exeWatcher = exeWatcher || setInterval(scanProcesses, 1500);
}

async function disableInstallBlock() {
  runReg(['delete', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/f']);
  clearInterval(exeWatcher);
  exeWatcher = null;
}

/* ======================== TASK MANAGER ======================== */

let taskMgrWatcher = null;

function scanTaskManager() {
  exec(`tasklist /FI "IMAGENAME eq ${BLOCK_TASKMGR_PATTERN}"`, (_, out) => {
    if (out?.toLowerCase().includes('taskmgr.exe')) {
      exec(`taskkill /F /IM "${BLOCK_TASKMGR_PATTERN}"`);
    }
  });
}

async function startBlockTaskManager() {
  taskMgrWatcher = taskMgrWatcher || setInterval(scanTaskManager, 800);
}

async function stopBlockTaskManager() {
  clearInterval(taskMgrWatcher);
  taskMgrWatcher = null;
}

/* ======================== EXPORT ======================== */

module.exports = { app };
