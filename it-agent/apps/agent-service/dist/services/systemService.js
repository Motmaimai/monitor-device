"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.initStates = exports.lockScreen = exports.stopBlockTaskManager = exports.startBlockTaskManager = exports.disableInstallBlock = exports.enableInstallBlock = exports.unlockBluetooth = exports.lockBluetooth = exports.unlockNetwork = exports.lockNetwork = exports.unlockUSB = exports.lockUSB = exports.unlockSetting = exports.lockSetting = void 0;
const child_process_1 = require("child_process");
const agent_config_1 = require("../config/agent.config");
const HIVE = 'HKLM';
const REGISTRY_EXPLORER_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const REGISTRY_SYSTEM_KEY = 'Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System';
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
const BLOCK_SETTING_PATTERNS = [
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
let settingWatcher = null;
let taskMgrWatcher = null;
let exeWatcher = null;
const runReg = (args) => {
    const result = (0, child_process_1.spawnSync)('reg', args, {
        windowsHide: true,
        encoding: 'utf8'
    });
    if (result.status !== 0) {
        const errorMsg = result.stderr ? result.stderr.trim() : `Registry error code: ${result.status}`;
        throw new Error(errorMsg);
    }
    return result.stdout;
};
const scanSetting = () => {
    (0, child_process_1.exec)('tasklist', (_, stdout) => {
        if (!stdout)
            return;
        stdout.split('\n').forEach(row => {
            const proc = row.split(/\s+/)[0]?.toLowerCase();
            if (BLOCK_SETTING_PATTERNS.some(p => proc === p)) {
                (0, child_process_1.exec)(`taskkill /F /IM "${proc}"`);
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
        (0, agent_config_1.writeConfig)({ lockSetting: true });
    }
    catch (e) { }
    settingWatcher = settingWatcher || setInterval(scanSetting, 500);
};
exports.lockSetting = lockSetting;
const unlockSetting = async () => {
    try {
        runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoControlPanel', '/f']);
        runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoDispCPL', '/f']);
        runReg(['delete', `${HIVE}\\${REGISTRY_EXPLORER_KEY}`, '/v', 'NoAddRemovePrograms', '/f']);
        runReg(['delete', `${HIVE}\\${REGISTRY_SYSTEM_KEY}`, '/v', 'DisableRegistryTools', '/f']);
        runReg(['delete', `${HIVE}\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Network`, '/v', 'NoNetConnections', '/f']);
        (0, agent_config_1.writeConfig)({ lockSetting: false });
    }
    catch (e) { }
    if (settingWatcher) {
        clearInterval(settingWatcher);
        settingWatcher = null;
    }
};
exports.unlockSetting = unlockSetting;
const lockUSB = async () => {
    // Logic khóa USB nếu cần bổ sung sau
};
exports.lockUSB = lockUSB;
const unlockUSB = async () => {
    // Logic mở khóa USB nếu cần bổ sung sau
};
exports.unlockUSB = unlockUSB;
const lockNetwork = () => {
    const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Up'} \vert{} Disable-NetAdapter -Confirm:$false";
    (0, child_process_1.execSync)(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
    (0, agent_config_1.writeConfig)({ lockNetwork: true });
};
exports.lockNetwork = lockNetwork;
const unlockNetwork = () => {
    const psCmd = "Get-NetAdapter | Where-Object {$_.Status -eq 'Disabled'} \vert{} Enable-NetAdapter -Confirm:$false";
    (0, child_process_1.execSync)(`powershell -Command "${psCmd}"`, { encoding: 'utf8' });
    (0, agent_config_1.writeConfig)({ lockNetwork: false });
};
exports.unlockNetwork = unlockNetwork;
const lockBluetooth = () => {
    runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
    try {
        (0, child_process_1.execSync)('net stop bthserv /y', { encoding: 'utf8' });
    }
    catch { }
    (0, agent_config_1.writeConfig)({ lockBluetooth: true });
};
exports.lockBluetooth = lockBluetooth;
const unlockBluetooth = () => {
    runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
    (0, agent_config_1.writeConfig)({ lockBluetooth: false });
};
exports.unlockBluetooth = unlockBluetooth;
const scanProcesses = () => {
    (0, child_process_1.exec)('tasklist', (_, stdout) => {
        if (!stdout)
            return;
        stdout.split('\n').forEach(row => {
            const proc = row.split(/\s+/)[0]?.toLowerCase();
            if (BLOCK_PATTERNS.some(p => proc?.includes(p))) {
                (0, child_process_1.exec)(`taskkill /F /IM "${proc}"`);
            }
        });
    });
};
const enableInstallBlock = async () => {
    runReg(['add', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/t', 'REG_DWORD', '/d', '2', '/f']);
    exeWatcher = exeWatcher || setInterval(scanProcesses, 1500);
    (0, agent_config_1.writeConfig)({ lockInstall: true });
};
exports.enableInstallBlock = enableInstallBlock;
const disableInstallBlock = async () => {
    runReg(['delete', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/f']);
    if (exeWatcher) {
        clearInterval(exeWatcher);
        exeWatcher = null;
    }
    (0, agent_config_1.writeConfig)({ lockInstall: false });
};
exports.disableInstallBlock = disableInstallBlock;
const scanTaskManager = () => {
    (0, child_process_1.exec)(`tasklist /FI "IMAGENAME eq ${BLOCK_TASKMGR_PATTERN}"`, (_, out) => {
        if (out?.toLowerCase().includes('taskmgr.exe')) {
            (0, child_process_1.exec)(`taskkill /F /IM "${BLOCK_TASKMGR_PATTERN}"`);
        }
    });
};
const startBlockTaskManager = async () => {
    taskMgrWatcher = taskMgrWatcher || setInterval(scanTaskManager, 800);
    (0, agent_config_1.writeConfig)({ lockTaskMgr: true });
};
exports.startBlockTaskManager = startBlockTaskManager;
const stopBlockTaskManager = async () => {
    if (taskMgrWatcher) {
        clearInterval(taskMgrWatcher);
        taskMgrWatcher = null;
    }
    (0, agent_config_1.writeConfig)({ lockTaskMgr: false });
};
exports.stopBlockTaskManager = stopBlockTaskManager;
const lockScreen = () => {
    return new Promise((resolve, reject) => {
        (0, child_process_1.exec)('rundll32.exe user32.dll,LockWorkStation', (error) => {
            if (error) {
                console.error('[LockScreen Error]:', error.message);
                return reject(error);
            }
            resolve(true);
        });
    });
};
exports.lockScreen = lockScreen;
const initStates = () => {
    try {
        const config = (0, agent_config_1.readConfig)();
        if (!config)
            return;
        console.log('[InitStates]: Đang khôi phục trạng thái bảo mật từ config local...');
        if (config.lockSetting)
            (0, exports.lockSetting)();
        if (config.lockUSB)
            (0, exports.lockUSB)();
        if (config.lockNetwork)
            (0, exports.lockNetwork)();
        if (config.lockBluetooth)
            (0, exports.lockBluetooth)();
        if (config.lockInstall)
            (0, exports.enableInstallBlock)();
        if (config.lockTaskMgr)
            (0, exports.startBlockTaskManager)();
    }
    catch (e) {
        console.error('[InitStates Error]:', e.message);
    }
};
exports.initStates = initStates;
