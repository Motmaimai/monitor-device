import { execFile, execFileSync, spawnSync } from 'child_process';
import { readConfig, writeConfig } from '../config/agentConfig';
import { log, errorMessage } from '../utils/logger';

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

/** A policy the agent knows about but cannot apply safely; routes map it to HTTP 501. */
export class NotSupportedError extends Error {}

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

// `reg delete` fails when the value is already absent (localized message), so check first:
// unlocking something that is not locked is a success, not an error.
const regValueExists = (key: string, name: string): boolean =>
  spawnSync('reg', ['query', key, '/v', name], { windowsHide: true }).status === 0;

const regDeleteValue = (key: string, name: string): void => {
  if (regValueExists(key, name)) runReg(['delete', key, '/v', name, '/f']);
};

/* ---------------- process guard ---------------- */

export interface ProcessRow {
  name: string;
  pid: number;
  session: number;
}

/** Parses `tasklist /FO CSV /NH` ("Image Name","PID","Session Name","Session#","Mem Usage"). */
export const parseTasklistCsv = (output: string): ProcessRow[] =>
  output
    .split(/\r?\n/)
    .map((line) => line.match(/"([^"]*)"/g)?.map((cell) => cell.slice(1, -1)) || [])
    .filter((cells) => cells.length >= 4)
    .map((cells) => ({
      name: cells[0].toLowerCase(),
      pid: Number(cells[1]),
      session: Number(cells[3].replace(/[^\d]/g, '')),
    }))
    .filter((row) => Number.isInteger(row.pid) && row.pid > 0 && Number.isInteger(row.session));

/**
 * Kills processes whose image name matches, but only in interactive sessions (session != 0).
 * Session 0 holds services and the agent's own children (cmd.exe for exec-cmd, cscript.exe for
 * licence scans, powershell.exe), which the old name-only `taskkill /IM` also killed.
 */
const killMatching = (matches: (name: string) => boolean): void => {
  execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true }, (err, stdout) => {
    if (err || !stdout) return;
    for (const row of parseTasklistCsv(stdout)) {
      if (row.session === 0 || row.pid === process.pid || !matches(row.name)) continue;
      execFile('taskkill', ['/F', '/PID', String(row.pid)], { windowsHide: true }, (killErr) => {
        if (killErr) log.warn('policy.kill_failed', { name: row.name, pid: row.pid });
        else log.info('policy.process_killed', { name: row.name, pid: row.pid, session: row.session });
      });
    }
  });
};

const settingPatterns = BLOCK_SETTING_PATTERNS.map((p) => p.toLowerCase());
const scanSetting = (): void => killMatching((name) => settingPatterns.includes(name));
const scanProcesses = (): void => killMatching((name) => BLOCK_PATTERNS.some((p) => name.includes(p)));
const scanTaskManager = (): void => killMatching((name) => name === BLOCK_TASKMGR_PATTERN);

/* ---------------- policies ---------------- */
// Each lock/unlock throws when it could not be applied, so the caller (backend) gets a failure
// instead of a success it would record in the database; config is updated only on success.

const EXPLORER_KEY = `${HIVE}\\${REGISTRY_EXPLORER_KEY}`;
const SYSTEM_KEY = `${HIVE}\\${REGISTRY_SYSTEM_KEY}`;
const NETWORK_POLICY_KEY = `${HIVE}\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Network`;

export const lockSetting = async (): Promise<void> => {
  runReg(['add', EXPLORER_KEY, '/v', 'NoControlPanel', '/t', 'REG_DWORD', '/d', '1', '/f']);
  runReg(['add', EXPLORER_KEY, '/v', 'NoDispCPL', '/t', 'REG_DWORD', '/d', '1', '/f']);
  runReg(['add', EXPLORER_KEY, '/v', 'NoAddRemovePrograms', '/t', 'REG_DWORD', '/d', '1', '/f']);
  runReg(['add', SYSTEM_KEY, '/v', 'DisableRegistryTools', '/t', 'REG_DWORD', '/d', '2', '/f']);
  runReg(['add', NETWORK_POLICY_KEY, '/v', 'NoNetConnections', '/t', 'REG_DWORD', '/d', '1', '/f']);

  settingWatcher = settingWatcher || setInterval(scanSetting, 10*60*1000);
  writeConfig({ lockSetting: true });
};

export const unlockSetting = async (): Promise<void> => {
  if (settingWatcher) {
    clearInterval(settingWatcher);
    settingWatcher = null;
  }
  regDeleteValue(EXPLORER_KEY, 'NoControlPanel');
  regDeleteValue(EXPLORER_KEY, 'NoDispCPL');
  regDeleteValue(EXPLORER_KEY, 'NoAddRemovePrograms');
  regDeleteValue(SYSTEM_KEY, 'DisableRegistryTools');
  regDeleteValue(NETWORK_POLICY_KEY, 'NoNetConnections');

  writeConfig({ lockSetting: false });
};

// USB storage blocking was never implemented (the functions were empty but reported success).
export const lockUSB = async (): Promise<void> => {
  throw new NotSupportedError('USB storage blocking is not implemented by this agent version');
};

export const unlockUSB = async (): Promise<void> => {
  throw new NotSupportedError('USB storage blocking is not implemented by this agent version');
};

// Disabling every active adapter also cuts the agent off from the server, so the unlock command
// could never be delivered and the policy is re-applied at every start. Refused until a design
// keeps the management connection (the previous command never ran: its pipeline was corrupted).
export const lockNetwork = (): void => {
  throw new NotSupportedError(
    'Network blocking is disabled: it would disconnect this agent from the server with no remote way to undo it'
  );
};

export const unlockNetwork = (): void => {
  throw new NotSupportedError('Network blocking is disabled on this agent version');
};

export const lockBluetooth = (): void => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '4', '/f']);
  // The service may already be stopped; the registry change keeps it off after reboot.
  try {
    execFileSync('net', ['stop', 'bthserv', '/y'], { encoding: 'utf8', windowsHide: true });
  } catch {}
  writeConfig({ lockBluetooth: true });
};

export const unlockBluetooth = (): void => {
  runReg(['add', REGISTRY_BLUETOOTH_KEY, '/v', 'Start', '/t', 'REG_DWORD', '/d', '3', '/f']);
  writeConfig({ lockBluetooth: false });
};

export const enableInstallBlock = async (): Promise<void> => {
  runReg(['add', REGISTRY_INSTALL_KEY, '/v', 'DisableMSI', '/t', 'REG_DWORD', '/d', '2', '/f']);
  exeWatcher = exeWatcher || setInterval(scanProcesses, 10*60*1000);
  writeConfig({ lockInstall: true });
};

export const disableInstallBlock = async (): Promise<void> => {
  if (exeWatcher) {
    clearInterval(exeWatcher);
    exeWatcher = null;
  }
  regDeleteValue(REGISTRY_INSTALL_KEY, 'DisableMSI');
  writeConfig({ lockInstall: false });
};

export const startBlockTaskManager = async (): Promise<void> => {
  taskMgrWatcher = taskMgrWatcher || setInterval(scanTaskManager, 10*60*1000);
  writeConfig({ lockTaskMgr: true });
};

export const stopBlockTaskManager = async (): Promise<void> => {
  if (taskMgrWatcher) {
    clearInterval(taskMgrWatcher);
    taskMgrWatcher = null;
  }
  writeConfig({ lockTaskMgr: false });
};

/** Stops the watchers (service shutdown); registry policies stay as configured. */
export const stopWatchers = (): void => {
  [settingWatcher, taskMgrWatcher, exeWatcher].forEach((w) => w && clearInterval(w));
  settingWatcher = taskMgrWatcher = exeWatcher = null;
};

/**
 * Re-applies the locks recorded in config after a restart: the registry policies persist, but
 * the process watchers live in memory and were previously never restarted.
 */
export const initStates = async (): Promise<void> => {
  const config = readConfig();
  if (!config) return;
  const restore: [boolean | undefined, string, () => unknown][] = [
    [config.lockSetting, 'setting', lockSetting],
    [config.lockBluetooth, 'bluetooth', lockBluetooth],
    [config.lockInstall, 'install', enableInstallBlock],
    [config.lockTaskMgr, 'task-manager', startBlockTaskManager],
  ];
  for (const [enabled, name, apply] of restore) {
    if (!enabled) continue;
    try {
      await apply();
      log.info('policy.restored', { policy: name });
    } catch (err) {
      log.error('policy.restore_failed', { policy: name, error: errorMessage(err) });
    }
  }
};
