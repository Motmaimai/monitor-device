import fs from 'fs';
import path from 'path';
import os from 'os';
import { randomUUID } from 'node:crypto';
import { AGENT_VERSION } from '../version';
import { log, errorMessage } from '../utils/logger';

// Định nghĩa kiểu dữ liệu cho cấu hình hệ thống
export interface AgentConfig {
  server?: string;
  version?: string;
  device?: string;
  username?: string;
  factory?: string;
  part?: string;
  lockSetting?: boolean;
  lockUSB?: boolean;
  usbManagementEnabled?: boolean;
  lockNetwork?: boolean;
  lockBluetooth?: boolean;
  lockInstall?: boolean;
  lockTaskMgr?: boolean;
  lastOfficeScan?: number;
  lastLicenseScan?: number;
  lastInventoryHash?: string;
  lastInventoryAt?: number;
  /** Cached USB access policy set for this machine (approved usbIds), for offline/startup default-deny. */
  usbPolicies?: { usbId: string; allow: boolean }[];
  /** Extra source addresses (IP or CIDR) allowed to call backend-only routes. */
  hookAllowedSources?: string[];
  updatedAt?: string;
  [key: string]: any;
}

export const DEFAULT_SERVER = 'http://100.100.155.248:8000';
const LEGACY_DIR_NAME = 'it-agent-service';

export const isObjectId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);

export const isServerUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname;
  } catch {
    return false;
  }
};

/**
 * Where config.json lives.
 * - Installed service: IT_AGENT_DATA_DIR (set by the service definition to %ProgramData%\ITAgent,
 *   machine-wide and writable only by SYSTEM/Administrators).
 * - Development / manual runs: the previous per-user location (%APPDATA%\it-agent-service).
 */
export function getConfigDir(): string {
  if (process.env.IT_AGENT_DATA_DIR) return process.env.IT_AGENT_DATA_DIR;
  return legacyDirFor(process.env.APPDATA);
}

function legacyDirFor(appData: string | undefined): string {
  const base =
    appData ||
    (process.platform === 'darwin'
      ? path.join(os.homedir(), 'Library', 'Application Support')
      : path.join(os.homedir(), '.config'));
  return path.join(base, LEGACY_DIR_NAME);
}

export function getConfigPath(): string {
  return path.join(getConfigDir(), 'config.json');
}

export const readConfig = (): AgentConfig | null => {
  try {
    const configFile = getConfigPath();
    const primary = readCandidate(configFile);
    const backup = !primary || !isServerUrl(primary.server) ? readCandidate(configFile + '.bak') : undefined;
    const recovered = { ...backup, ...primary };
    const config: AgentConfig = { ...recovered, server: isServerUrl(recovered.server) ? recovered.server : isServerUrl(backup?.server) ? backup!.server : DEFAULT_SERVER, usbManagementEnabled: recovered.usbManagementEnabled === true };
    if (!primary || !isServerUrl(primary.server)) {
      if (!primary && fs.existsSync(configFile)) fs.copyFileSync(configFile, configFile + `.corrupt-${Date.now()}-${randomUUID()}`);
      atomicWrite(configFile, config);
      log.warn('config.recovered', { source: backup ? 'backup' : 'defaults' });
    }
    return config;
  } catch (err) {
    log.error('config.read_failed', { error: errorMessage(err) });
    return null;
  }
};

function readCandidate(file: string): AgentConfig | undefined {
  try {
    const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').trim();
    if (!raw) return undefined;
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length ? value : undefined;
  } catch (error) {
    if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error; // ACL/disk failures must remain visible, never reset configuration.
  }
}

function atomicWrite(file: string, value: AgentConfig): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  let fd: number | undefined;
  try {
    fd = fs.openSync(temp, 'wx');
    fs.writeFileSync(fd, JSON.stringify(value, null, 2), 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(temp, file);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
  }
}

export const writeConfig = (data: Partial<AgentConfig> = {}): boolean => {
  try {
    const configFile = getConfigPath();

    // ➕ Tự động tạo thư mục cha nếu chưa tồn tại (Tránh lỗi ENOENT khi chạy node.exe độc lập)
    const dirPath = path.dirname(configFile);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }

    const oldConfig = readConfig();

    // ❗ Nếu đọc lỗi → không ghi đè
    if (oldConfig === null) {
      log.error('config.write_skipped', { reason: 'existing config unreadable' });
      return false;
    }

    const newConfig: AgentConfig = {
      ...oldConfig,
      ...data,
      updatedAt: new Date().toISOString(),
    };
    if (!isServerUrl(newConfig.server)) newConfig.server = DEFAULT_SERVER;

    // backup trước khi ghi
    if (fs.existsSync(configFile) && readCandidate(configFile)) {
      try {
        atomicWrite(configFile + '.bak', oldConfig);
      } catch (e) {
        log.warn('config.backup_failed', { error: errorMessage(e) });
      }
    }

    // ✅ ghi file an toàn (atomic write)
    atomicWrite(configFile, newConfig);

    return true;
  } catch (err) {
    log.error('config.write_failed', { error: errorMessage(err) });
    return false;
  }
};

/**
 * First start of the machine-wide service: carry over the device identity from the locations
 * older versions used. Only fields that cannot redirect the service are taken from
 * user-writable profiles; `server` is trusted only from the SYSTEM profile copy.
 */
export function migrateLegacyConfig(): void {
  if (!process.env.IT_AGENT_DATA_DIR) return;
  const existing = readCandidate(getConfigPath());
  if (existing && (isServerUrl(existing.server) || isObjectId(existing.device))) return;

  const candidates: { file: string; trusted: boolean }[] = [];
  candidates.push({ file: path.join(legacyDirFor(process.env.APPDATA), 'config.json'), trusted: true });

  // IT_AGENT_USERS_DIR exists for tests; on Windows profiles live in %SystemDrive%\Users.
  const usersRoot =
    process.env.IT_AGENT_USERS_DIR || (process.env.SystemDrive ? `${process.env.SystemDrive}\\Users` : null);
  if (usersRoot && fs.existsSync(usersRoot)) {
    for (const user of safeReaddir(usersRoot)) {
      candidates.push({
        file: path.join(usersRoot, user, 'AppData', 'Roaming', LEGACY_DIR_NAME, 'config.json'),
        trusted: false,
      });
    }
  }

  const found = candidates
    .map((c) => ({ ...c, mtime: safeMtime(c.file) }))
    .filter((c) => c.mtime > 0)
    .sort((a, b) => Number(b.trusted) - Number(a.trusted) || b.mtime - a.mtime);
  if (!found.length) return;

  const source = found[0];
  try {
    const legacy = JSON.parse(fs.readFileSync(source.file, 'utf8'));
    const imported: Partial<AgentConfig> = {};
    if (isObjectId(legacy.device)) imported.device = legacy.device;
    if (isObjectId(legacy.factory)) imported.factory = legacy.factory;
    if (isObjectId(legacy.part)) imported.part = legacy.part;
    if (typeof legacy.username === 'string') imported.username = legacy.username.slice(0, 100);
    if (source.trusted && isServerUrl(legacy.server)) imported.server = legacy.server;
    writeConfig(imported);
    log.info('config.migrated', { from: source.trusted ? 'system-profile' : 'user-profile', fields: Object.keys(imported) });
  } catch (err) {
    log.warn('config.migration_failed', { error: errorMessage(err) });
  }
}

function safeReaddir(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function safeMtime(file: string): number {
  try {
    return fs.statSync(file).mtimeMs;
  } catch {
    return 0;
  }
}

// Khởi tạo config (KHÔNG overwrite)
export const init = (): void => {
  migrateLegacyConfig();

  const current = readConfig();

  // nếu đọc lỗi → không làm gì
  if (current === null) {
    log.error('config.init_skipped', { reason: 'config unreadable' });
    return;
  }

  const patch: Partial<AgentConfig> = { version: AGENT_VERSION };
  // An invalid or missing server would make every backend call fail; fall back to the default.
  if (!isServerUrl(current.server)) patch.server = DEFAULT_SERVER;
  writeConfig(patch);
};
