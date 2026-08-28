const { exec, execSync, spawnSync, spawn } = require('child_process');
const { readConfig, writeConfig } = require('../config');

const HIVE = 'HKLM';
const REGISTRY_SETTING_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SETTING_VALUE = 'NoControlPanel';
const REGISTRY_USBSTOR_KEY = 'HKLM\\System\\CurrentControlSet\\Services\\USBSTOR';
const REGISTRY_BLUETOOTH_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\BTHPORT';
const REGISTRY_INSTALL_KEY = 'HKLM\\Software\\Policies\\Microsoft\\Windows\\Installer';

const REGISTRY_EXPLORER_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SYSTEM_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System';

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

const BLOCK_SETTING_PATTERNS = [

  // =========================
  // Windows Settings / Control Panel
  // =========================
  'systemsettings.exe',
  'systemsettingsadminflow.exe',
  'control.exe',

  'appwiz.cpl',
  'ncpa.cpl',
  'desk.cpl',
  'inetcpl.cpl',
  'main.cpl',
  'sysdm.cpl',
  'firewall.cpl',
  'bthprops.cpl',
  'powercfg.cpl',
  'mmsys.cpl',
  'hdwwiz.cpl',
  'intl.cpl',
  'timedate.cpl',
  'telephon.cpl',
  'colormgmt.cpl',
  'irprops.cpl',
  'wscui.cpl',

  // Additional Control Panel
  'access.cpl',          // Accessibility
  'joy.cpl',             // Game Controllers
  'mapi32.cpl',          // Mail
  'mlcfg32.cpl',         // Mail profile (Office)
  'tabletpc.cpl',        // Tablet PC
  'wfs.exe',             // Windows Fax and Scan
  'hdwwiz.cpl',
  'desk.cpl',
  'mmsys.cpl',
  'telephon.cpl',

  // =========================
  // User / Account
  // =========================
  'netplwiz.exe',
  'userpasswords2.exe',
  'credwiz.exe',
  'ComputerDefaults.exe',
  'UserAccountControlSettings.exe',

  // =========================
  // Administrative Tools
  // =========================
  'azman.msc',
  'compmgmt.msc',
  'devmgmt.msc',
  'diskmgmt.msc',
  'eventvwr.msc',
  'fsmgmt.msc',
  'gpedit.msc',
  'lusrmgr.msc',
  'perfmon.msc',
  'rsop.msc',
  'secpol.msc',
  'services.msc',
  'taskschd.msc',
  'printmanagement.msc',
  'wmimgmt.msc',          // WMI Control
  'certmgr.msc',          // Certificates
  'certlm.msc',           // Local Machine Certificates
  'comexp.msc',           // Component Services
  'dfrgui.exe',           // Optimize Drives
  'diskpart.exe',         // Disk partition management CLI
  'cleanmgr.exe',         // Disk Cleanup

  // =========================
  // System Configuration
  // =========================
  'msconfig.exe',
  'regedit.exe',
  'regedt32.exe',

  // =========================
  // Windows Features / Optional Components
  // =========================
  'OptionalFeatures.exe',

  // =========================
  // Display / Projection
  // =========================
  'DisplaySwitch.exe',

  // =========================
  // Accessibility
  // =========================
  'Narrator.exe',
  'Magnify.exe',
  'osk.exe',
  'utilman.exe',
  'sethc.exe',

  // =========================
  // Screenshot / Capture
  // =========================
  'SnippingTool.exe',

  // =========================
  // Windows Management
  // =========================
  'mmc.exe',
  'powershell.exe',
  'pwsh.exe',
  'cmd.exe',
  'wscript.exe',
  'cscript.exe',

];

let settingWatcher = null;
let taskMgrWatcher = null;
let usbWatcher = null;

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

const scanSetting = () => {
  exec('tasklist', (_, stdout) => {
    if (!stdout) return;
    stdout.split('\n').forEach(row => {
      const proc = row.split(/\s+/)[0]?.toLowerCase();
      if (BLOCK_SETTING_PATTERNS.some(p => proc === p)) {
        exec(`taskkill /F /IM "${proc}"`);
      }
    });
  });
};

const lockSetting = async () => {
  try {
    runReg(['add', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoControlPanel', '/t', 'REG_DWORD', '/d', '1', '/f']);
    runReg(['add', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoDispCPL', '/t', 'REG_DWORD', '/d', '1', '/f']);
    runReg(['add', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoAddRemovePrograms', '/t', 'REG_DWORD', '/d', '1', '/f']);
    runReg(['add', `${HIVE}\\${REGISTRY_SYSTEM_KEY}`, '/v', 'DisableRegistryTools', '/t', 'REG_DWORD', '/d', '2', '/f']);
    runReg(['add', `${HIVE}\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Network`, '/v', 'NoNetConnections', '/t', 'REG_DWORD', '/d', '1', '/f']);

    writeConfig({ lockSetting: true });
  } catch (e) {}
  
  settingWatcher = settingWatcher || setInterval(scanSetting, 500);
};

const unlockSetting = async () => {
  try {
    runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoControlPanel', '/f']);
    runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoDispCPL', '/f']);
    runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoAddRemovePrograms', '/f']);
    runReg(['delete', `${HIVE}\\${REGISTRY_SYSTEM_KEY}`, '/v', 'DisableRegistryTools', '/f']);
    runReg(['delete', `${HIVE}\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Network`, '/v', 'NoNetConnections', '/f']);

    writeConfig({ lockSetting: false });
  } catch (e) {}
  
  clearInterval(settingWatcher);
  settingWatcher = null;
};

const lockUSB = async () => {
  
};

const unlockUSB = async () => {
 
};


const lockNetwork = () => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} | Disable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
  writeConfig({ lockNetwork: true });
};

const unlockNetwork = () => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Disabled'} | Enable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
  writeConfig({ lockNetwork: false });
};


const lockBluetooth = () => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
  try { execSync('net stop bthserv /y', { encoding: 'utf8' }); } catch {}
  writeConfig({ lockBluetooth: true });
};

const unlockBluetooth = () => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
  writeConfig({ lockBluetooth: false });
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
  writeConfig({ lockInstall: true });
}

const disableInstallBlock = async() => {
  runReg(['delete', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/f']);
  clearInterval(exeWatcher);
  exeWatcher = null;
  writeConfig({ lockInstall: false });
}

const scanTaskManager = () => {
  exec(`tasklist /FI "IMAGENAME eq ${BLOCK_TASKMGR_PATTERN}"`, (_, out) => {
    if (out?.toLowerCase().includes('taskmgr.exe')) {
      exec(`taskkill /F /IM "${BLOCK_TASKMGR_PATTERN}"`);
    }
  });
}

const startBlockTaskManager = async () => {
  taskMgrWatcher = taskMgrWatcher || setInterval(scanTaskManager, 800);
  writeConfig({ lockTaskMgr: true });
}

const stopBlockTaskManager = async () => {
  clearInterval(taskMgrWatcher);
  taskMgrWatcher = null;
  writeConfig({ lockTaskMgr: false });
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

const initStates = () => {
  try {
    const config = readConfig();
    if (!config) return;
    console.log('[InitStates]: Đang khôi phục trạng thái bảo mật từ config local...');
    if (config.lockSetting) lockSetting();
    if (config.lockUSB) lockUSB();
    if (config.lockNetwork) lockNetwork();
    if (config.lockBluetooth) lockBluetooth();
    if (config.lockInstall) enableInstallBlock();
    if (config.lockTaskMgr) startBlockTaskManager();

  } catch (e) {
    console.error('[InitStates Error]:', e.message);
  }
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
    lockScreen,
    initStates
};