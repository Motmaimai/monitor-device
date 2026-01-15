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
  res.send('Hello from your REST API!');
});

app.get('/config', (_, res) => {
  res.status(200).json({ success: true, result: readConfig() });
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

    res.status(200).json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false });
  }
});

app.get('/factory', async (_, res) => {
  const { data } = await apiGet('api-public/factory/listAll');
  res.status(200).json({ success: true, result: data.result });
});

app.get('/part', async (_, res) => {
  const { data } = await apiGet('api-public/part/listAll');
  res.status(200).json({ success: true, result: data.result });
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

app.get('/systeminformation', async (_, res) => {
  const system = await si.get(SYSTEM_OBJECT);
  res.json({ success: true, result: system });
});

app.get('/installed-apps', async (_, res) => {
  res.json({ result: await getInstalledApps() });
});

app.get('/tracking', async (_, res) => {
  const config = readConfig();
  const system = await si.get(SYSTEM_OBJECT);
  const apps = await getInstalledApps();
  const office = await getOfficeProducts();

  res.json({
    success: true,
    result: {
      ...system,
      program: apps,
      info: config,
      office,
      windowsKey: cleanSlmgrJson(getSlmgrInfo())
    }
  });
});

/* ======================== HOOKS ======================== */

app.post('/hook/violation', (req, res) => {
  showWinNotification(req.body.message);
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/block-setting', (_, res) => {
  lockSetting();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/unblock-setting', (_, res) => {
  unlockSetting();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/block-usbstor', (_, res) => {
  lockUSB();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/unblock-usbstor', (_, res) => {
  unlockUSB();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/block-install', async (_, res) => {
  await enableInstallBlock();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/unblock-install', async (_, res) => {
  await disableInstallBlock();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/block-task-manager', async (_, res) => {
  await startBlockTaskManager();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/unblock-task-manager', async (_, res) => {
  await stopBlockTaskManager();
  res.json({ success: true, message: 'Hooking action success !' });
});

app.post('/hook/exec-cmd', async (req, res) => {
  const { cmd, cwd, timeout } = req.body;

  if (!cmd) {
    return res.status(400).json({ message: "cmd is required" });
  }

  try {
    const result = await executeCmd({ cmd, cwd, timeout });
    res.json({
      success: true,
      result,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message,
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
