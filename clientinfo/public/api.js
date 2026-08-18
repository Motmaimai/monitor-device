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

const HIVE = 'HKLM';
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

// Middleware xử lý lỗi tập trung
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch((err) => {
    console.error(`[API Error] ${req.url}:`, err.message);
    res.status(500).json({
      success: false,
      result: null,
      message: err.message || "Internal Server Error",
      error: err.toString()
    });
  });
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

app.get('/ping',asyncHandler (async (_, res) => {
  return res.status(200).json({
    success: true,
    message: 'Hello from your REST API!',
  });
}));

app.get('/config',asyncHandler (async (_, res) => {
  const data = readConfig();
  
  if (!data) {
    // Dùng return để dừng hàm ngay lập tức
    return res.status(404).json({ success: false, message: "Config not found" });
  }

  // Code ở đây chỉ chạy nếu điều kiện trên không thỏa mãn
  return res.status(200).json({ success: true, result: data });
}));

app.post('/information', asyncHandler (async (req, res) => {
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
}));

app.get('/factory', asyncHandler (async (_, res) => {
  const { data } = await apiGet('api-public/factory/listAll');
  
  return res.status(200).json({ 
    success: true, 
    result: data.result 
  });
}));

app.get('/part', asyncHandler (async (_, res) => {
  const { data } = await apiGet('api-public/part/listAll');
  
  return res.status(200).json({ 
    success: true, 
    result: data.result 
  });
}));

app.post('/system', asyncHandler (async (req, res) => {
  const obj = req.body;
  const system = await si.get(obj);
  
  // Trả về kết quả thành công theo chuẩn format
  return res.status(200).json({
    success: true,
    result: system,
    message: 'Get system information success'
  });
}));

app.get('/systeminformation', asyncHandler (async  (_, res) => {
  const system = await si.get(SYSTEM_OBJECT);
  
  return res.status(200).json({
    success: true,
    result: system,
    message: 'Get system information success'
  });
}));

app.get('/installed-apps', asyncHandler (async (_, res) => {
  const apps = await getInstalledApps();
  
  return res.status(200).json({
    success: true,
    result: apps,
    message: 'Get installed apps success'
  });
}));

app.get('/tracking', asyncHandler(async (_, res) => {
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
    })
  }) 
);
/* ======================== HOOKS ======================== */

app.post('/hook/violation', asyncHandler(async (req, res) => {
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
}));

app.post('/hook/block-setting', asyncHandler(async (_, res) => {
  // Thực hiện logic khóa cài đặt
  lockSetting();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/unblock-setting',asyncHandler(async (_, res) => {
  // Thực hiện logic mở khóa cài đặt
  unlockSetting();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/block-usbstor',asyncHandler(async (_, res) => {
  // Thực hiện logic khóa cổng USB
  lockUSB();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/unblock-usbstor',asyncHandler(async (_, res) => {
  // Thực hiện logic mở khóa cổng USB
  unlockUSB();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/block-install',asyncHandler(async (_, res) => {
  // Thực hiện logic chặn cài đặt ứng dụng
  await enableInstallBlock();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/unblock-install',asyncHandler(async (_, res) => {
  // Thực hiện logic bỏ chặn cài đặt ứng dụng
  await disableInstallBlock();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/block-task-manager',asyncHandler(async (_, res) => {
  // Thực hiện logic chặn Task Manager
  await startBlockTaskManager();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

app.post('/hook/unblock-task-manager',asyncHandler(async  (_, res) => {
  // Thực hiện logic bỏ chặn Task Manager
  await stopBlockTaskManager();

  return res.status(200).json({
    success: true,
    result: null,
    message: 'Hooking action success !'
  });
}));

// Hook khóa màn hình khẩn cấp
app.post('/hook/lock-screen', asyncHandler(async (_, res) => {
  exec('rundll32.exe user32.dll,LockWorkStation');
  return res.status(200).json({
    success: true,
    result: null,
    message: 'Screen locked successfully!'
  });
}));

app.post('/hook/block-network', asyncHandler(async (_, res) => {
  lockNetwork();
  return res.status(200).json({
    success: true,
    result: null,
    message: 'Network blocked successfully!'
  });
}));

app.post('/hook/unblock-network', asyncHandler(async (_, res) => {
  unlockNetwork();
  return res.status(200).json({
    success: true,
    result: null,
    message: 'Network unblocked successfully!'
  });
}));

app.post('/hook/block-bluetooth', asyncHandler(async (_, res) => {
  lockBluetooth();
  return res.status(200).json({
    success: true,
    result: null,
    message: 'Bluetooth blocked successfully!'
  });
}));

app.post('/hook/unblock-bluetooth', asyncHandler(async (_, res) => {
  unlockBluetooth();
  return res.status(200).json({
    success: true,
    result: null,
    message: 'Bluetooth unblocked successfully!'
  });
}));

app.post('/hook/exec-cmd', asyncHandler(async (req, res) => {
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

  const result = await executeCmd({ cmd, cwd, timeout });

  return res.status(200).json({
    success: true,
    result: result,
    message: 'Command executed successfully'
  });
}));

/* ======================== EXEC CMD ======================== */

const executeCmd = ({ cmd, cwd, timeout = 20000 }) => {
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

const isBlockedCommand = (cmd) => {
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

const runReg = (args) => {
  const result = spawnSync('reg', args, { 
    windowsHide: true, 
    encoding: 'utf8' // Chuyển kết quả về dạng text để dễ đọc
  });

  // Kiểm tra nếu status khác 0 (tức là lệnh reg thất bại)
  if (result.status !== 0) {
    const errorMsg = result.stderr ? result.stderr.trim() : `Registry error code: ${result.status}`;
    throw new Error(errorMsg); 
  }
  
  return result.stdout; // Trả về kết quả nếu thành công
}

const lockSetting = () => {
  runReg(['add', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/f']);
  runReg(['add', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE, '/t', 'REG_DWORD', '/d', '1', '/f']);
}

const unlockSetting = () => {
  runReg(['delete', `${HIVE}\\${REGISTRY_SETTING_KEY}`, '/v', REGISTRY_SETTING_VALUE, '/f']);
}

const lockUSB = () => {
  runReg(['add', REGISTRY_USBSTOR_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
}

const unlockUSB = () => {
  runReg(['add', REGISTRY_USBSTOR_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
}

/* ======================== NETWORK & BLUETOOTH CONTROL ======================== */

// 1. Khóa mạng: Disable các adapter đang Up (dùng nháy đơn 'Up' bên trong)
const lockNetwork = () => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Disable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
};

// 2. Mở mạng: Enable các adapter đang Disabled (dùng nháy đơn 'Disabled' bên trong)
const unlockNetwork = () => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Disabled'} | Enable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
};

// 2. Khóa / Mở Bluetooth thông qua Registry
const REGISTRY_BLUETOOTH_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\BTHPORT';

const lockBluetooth = () => {
  // Đổi giá trị Start thành 4 để vô hiệu hóa Bluetooth Driver
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
  // Ép dừng tiến trình dịch vụ Bluetooth nếu đang chạy
  try { execSync('net stop bthserv /y', { encoding: 'utf8' }); } catch {}
};

const unlockBluetooth = () => {
  // Đổi giá trị Start thành 3 để cho phép bật lại Bluetooth (Manual/Automatic)
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
};

/* ======================== INSTALL BLOCK ======================== */

let exeWatcher = null;

const scanProcesses = () => {
  exec('tasklist', (_, stdout) => {
    stdout.split('\n').forEach(row => {
      const proc = row.split(/\s+/)[0]?.toLowerCase();
      if (BLOCK_PATTERNS.some(p => proc?.includes(p))) {
        exec(`taskkill /F /IM "${proc}"`);
      }
    });
  });
}

const enableInstallBlock = async () => {
  runReg(['add', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/t', 'REG_DWORD', '/d', '2', '/f']);
  exeWatcher = exeWatcher || setInterval(scanProcesses, 1500);
}

const disableInstallBlock = async() => {
  runReg(['delete', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/f']);
  clearInterval(exeWatcher);
  exeWatcher = null;
}

/* ======================== TASK MANAGER ======================== */

let taskMgrWatcher = null;

const scanTaskManager = () => {
  exec(`tasklist /FI "IMAGENAME eq ${BLOCK_TASKMGR_PATTERN}"`, (_, out) => {
    if (out?.toLowerCase().includes('taskmgr.exe')) {
      exec(`taskkill /F /IM "${BLOCK_TASKMGR_PATTERN}"`);
    }
  });
}

const startBlockTaskManager = async () => {
  taskMgrWatcher = taskMgrWatcher || setInterval(scanTaskManager, 800);
}

const stopBlockTaskManager = async () => {
  clearInterval(taskMgrWatcher);
  taskMgrWatcher = null;
}

/* ======================== EXPORT ======================== */

module.exports = { app };
