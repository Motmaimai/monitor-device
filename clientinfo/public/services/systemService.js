const { exec, execSync, spawnSync, spawn } = require('child_process');

const HIVE = 'HKLM';
const REGISTRY_SETTING_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SETTING_VALUE = 'NoControlPanel';
const REGISTRY_USBSTOR_KEY = 'HKLM\\System\\CurrentControlSet\\Services\\USBSTOR';
const REGISTRY_BLUETOOTH_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\BTHPORT';
const REGISTRY_INSTALL_KEY = 'HKLM\\Software\\Policies\\Microsoft\\Windows\\Installer';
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
const BLOCK_TASKMGR_PATTERN = 'taskmgr.exe';

const runReg = (args) => {
  const result = spawnSync('reg', args, { 
    windowsHide: true, 
    encoding: 'utf8' 
  });

  if (result.status !== 0) {
    const errorMsg = result.stderr ? result.stderr.trim() : `Registry error code: ${result.status}`;
    throw new Error(errorMsg); 
  }
  
  return result.stdout; 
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

const lockNetwork = () => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Disable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
};

const unlockNetwork = () => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Disabled'} | Enable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
};


const lockBluetooth = () => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
  try { execSync('net stop bthserv /y', { encoding: 'utf8' }); } catch {}
};

const unlockBluetooth = () => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
};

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

const lockScreen = () => {
  return new Promise((resolve, reject) => {
    exec('rundll32.exe user32.dll,LockWorkStation', (error) => {
      if (error) {
        console.error('[LockScreen Error]:', error.message);
        return reject(error);
      }
      resolve(true);
    });
  });
};

module.exports = {
    lockSetting,
    unlockSetting,
    lockUSB,
    unlockUSB,  
    lockNetwork,
    unlockNetwork,
    lockBluetooth,
    unlockBluetooth,
    enableInstallBlock, 
    disableInstallBlock,
    startBlockTaskManager,
    stopBlockTaskManager,
    lockScreen
};