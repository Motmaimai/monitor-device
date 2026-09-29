import { exec, execSync, spawnSync } from 'child_process';
import { readConfig, writeConfig } from '../config/agentConfig';

const HIVE = 'HKLM';
const REGISTRY_EXPLORER_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SYSTEM_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System';
const REGISTRY_BLUETOOTH_KEY = 'HKLM\\SYSTEM\\CurrentControlSet\\Services\\BTHPORT';
const REGISTRY_INSTALL_KEY = 'HKLM\\Software\\Policies\\Microsoft\\Windows\\Installer';

const BLOCK_PATTERNS: string[] = [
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

const BLOCK_SETTING_PATTERNS: string[] = [
  // Windows Settings / Control Panel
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
  'access.cpl',
  'joy.cpl',
  'mapi32.cpl',
  'mlcfg32.cpl',
  'tabletpc.cpl',
  'wfs.exe',
  // User / Account
  'netplwiz.exe',
  'userpasswords2.exe',
  'credwiz.exe',
  'ComputerDefaults.exe',
  'UserAccountControlSettings.exe',
  // Administrative Tools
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
  'wmimgmt.msc',
  'certmgr.msc',
  'certlm.msc',
  'comexp.msc',
  'dfrgui.exe',
  'diskpart.exe',
  'cleanmgr.exe',
  // System Configuration
  'msconfig.exe',
  'regedit.exe',
  'regedt32.exe',
  // Windows Features / Optional Components
  'OptionalFeatures.exe',
  // Display / Projection
  'DisplaySwitch.exe',
  // Accessibility
  'Narrator.exe',
  'Magnify.exe',
  'osk.exe',
  'utilman.exe',
  'sethc.exe',
  // Screenshot / Capture
  'SnippingTool.exe',
  // Windows Management
  'mmc.exe',
  'powershell.exe',
  'pwsh.exe',
  'cmd.exe',
  'wscript.exe',
  'cscript.exe',
];

let settingWatcher: NodeJS.Timeout | null = null;
let taskMgrWatcher: NodeJS.Timeout | null = null;
let exeWatcher: NodeJS.Timeout | null = null;

const runReg = (args: string[]): string => {
  const result = spawnSync('reg', args, { 
    windowsHide: true, 
    encoding: 'utf8' 
  });

  if (result.status !== 0) {
    const errorMsg = result.stderr ? result.stderr.trim() : `Registry error code: ${result.status}`;
    throw new Error(errorMsg); 
  }
  
  return result.stdout; 
};

const scanSetting = (): void => {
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

export const lockSetting = async (): Promise<void> => {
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

export const unlockSetting = async (): Promise<void> => {
  try {
    runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoControlPanel', '/f']);
    runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoDispCPL', '/f']);
    runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoAddRemovePrograms', '/f']);
    runReg(['delete', `${HIVE}\\${REGISTRY_SYSTEM_KEY}`, '/v', 'DisableRegistryTools', '/f']);
    runReg(['delete', `${HIVE}\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Network`, '/v', 'NoNetConnections', '/f']);

    writeConfig({ lockSetting: false });
  } catch (e) {}
  
  if (settingWatcher) {
    clearInterval(settingWatcher);
    settingWatcher = null;
  }
};

export const lockUSB = async (): Promise<void> => {
  // Logic khóa USB nếu cần bổ sung sau
};

export const unlockUSB = async (): Promise<void> => {
  // Logic mở khóa USB nếu cần bổ sung sau
};

export const lockNetwork = (): void => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} \vert{} Disable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
  writeConfig({ lockNetwork: true });
};

export const unlockNetwork = (): void => {
  const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Disabled'} \vert{} Enable-NetAdapter -Confirm:$false";
  execSync(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
  writeConfig({ lockNetwork: false });
};

export const lockBluetooth = (): void => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
  try { execSync('net stop bthserv /y', { encoding: 'utf8' }); } catch {}
  writeConfig({ lockBluetooth: true });
};

export const unlockBluetooth = (): void => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
  writeConfig({ lockBluetooth: false });
};

const scanProcesses = (): void => {
  exec('tasklist', (_, stdout) => {
    if (!stdout) return;
    stdout.split('\n').forEach(row => {
      const proc = row.split(/\s+/)[0]?.toLowerCase();
      if (BLOCK_PATTERNS.some(p => proc?.includes(p))) {
        exec(`taskkill /F /IM "${proc}"`);
      }
    });
  });
};

export const enableInstallBlock = async (): Promise<void> => {
  runReg(['add', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/t', 'REG_DWORD', '/d', '2', '/f']);
  exeWatcher = exeWatcher || setInterval(scanProcesses, 1500);
  writeConfig({ lockInstall: true });
};

export const disableInstallBlock = async (): Promise<void> => {
  runReg(['delete', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/f']);
  if (exeWatcher) {
    clearInterval(exeWatcher);
    exeWatcher = null;
  }
  writeConfig({ lockInstall: false });
};

const scanTaskManager = (): void => {
  exec(`tasklist /FI "IMAGENAME eq ${BLOCK_TASKMGR_PATTERN}"`, (_, out) => {
    if (out?.toLowerCase().includes('taskmgr.exe')) {
      exec(`taskkill /F /IM "${BLOCK_TASKMGR_PATTERN}"`);
    }
  });
};

export const startBlockTaskManager = async (): Promise<void> => {
  taskMgrWatcher = taskMgrWatcher || setInterval(scanTaskManager, 800);
  writeConfig({ lockTaskMgr: true });
};

export const stopBlockTaskManager = async (): Promise<void> => {
  if (taskMgrWatcher) {
    clearInterval(taskMgrWatcher);
    taskMgrWatcher = null;
  }
  writeConfig({ lockTaskMgr: false });
};

export const lockScreen = (): Promise<boolean> => {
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

export const initStates = (): void => {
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
  } catch (e: any) {
    console.error('[InitStates Error]:', e.message);
  }
};