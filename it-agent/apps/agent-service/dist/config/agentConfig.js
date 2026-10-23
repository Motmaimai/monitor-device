"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.init = exports.writeConfig = exports.readConfig = exports.isServerUrl = exports.isObjectId = exports.DEFAULT_SERVER = void 0;
exports.getConfigDir = getConfigDir;
exports.getConfigPath = getConfigPath;
exports.migrateLegacyConfig = migrateLegacyConfig;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const os_1 = __importDefault(require("os"));
const version_1 = require("../version");
const logger_1 = require("../utils/logger");
exports.DEFAULT_SERVER = 'http://100.100.155.248:8000';
const LEGACY_DIR_NAME = 'it-agent-service';
const isObjectId = (value) => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
exports.isObjectId = isObjectId;
const isServerUrl = (value) => {
    if (typeof value !== 'string')
        return false;
    try {
        const url = new URL(value);
        return (url.protocol === 'http:' || url.protocol === 'https:') && !!url.hostname;
    }
    catch {
        return false;
    }
};
exports.isServerUrl = isServerUrl;
/**
 * Where config.json lives.
 * - Installed service: IT_AGENT_DATA_DIR (set by the service definition to %ProgramData%\ITAgent,
 *   machine-wide and writable only by SYSTEM/Administrators).
 * - Development / manual runs: the previous per-user location (%APPDATA%\it-agent-service).
 */
function getConfigDir() {
    if (process.env.IT_AGENT_DATA_DIR)
        return process.env.IT_AGENT_DATA_DIR;
    return legacyDirFor(process.env.APPDATA);
}
function legacyDirFor(appData) {
    const base = appData ||
        (process.platform === 'darwin'
            ? path_1.default.join(os_1.default.homedir(), 'Library', 'Application Support')
            : path_1.default.join(os_1.default.homedir(), '.config'));
    return path_1.default.join(base, LEGACY_DIR_NAME);
}
function getConfigPath() {
    return path_1.default.join(getConfigDir(), 'config.json');
}
const readConfig = () => {
    try {
        const configFile = getConfigPath();
        if (!fs_1.default.existsSync(configFile)) {
            return {};
        }
        const raw = fs_1.default.readFileSync(configFile, 'utf8');
        if (!raw)
            return {};
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('config.json is not an object');
        }
        return parsed;
    }
    catch (err) {
        logger_1.log.error('config.read_failed', { error: (0, logger_1.errorMessage)(err) });
        return null;
    }
};
exports.readConfig = readConfig;
const writeConfig = (data = {}) => {
    try {
        const configFile = getConfigPath();
        // ➕ Tự động tạo thư mục cha nếu chưa tồn tại (Tránh lỗi ENOENT khi chạy node.exe độc lập)
        const dirPath = path_1.default.dirname(configFile);
        if (!fs_1.default.existsSync(dirPath)) {
            fs_1.default.mkdirSync(dirPath, { recursive: true });
        }
        const oldConfig = (0, exports.readConfig)();
        // ❗ Nếu đọc lỗi → không ghi đè
        if (oldConfig === null) {
            logger_1.log.error('config.write_skipped', { reason: 'existing config unreadable' });
            return false;
        }
        const newConfig = {
            ...oldConfig,
            ...data,
            updatedAt: new Date().toISOString(),
        };
        // backup trước khi ghi
        if (fs_1.default.existsSync(configFile)) {
            try {
                fs_1.default.copyFileSync(configFile, configFile + '.bak');
            }
            catch (e) {
                logger_1.log.warn('config.backup_failed', { error: (0, logger_1.errorMessage)(e) });
            }
        }
        // ✅ ghi file an toàn (atomic write)
        const tempFile = configFile + '.tmp';
        fs_1.default.writeFileSync(tempFile, JSON.stringify(newConfig, null, 2), 'utf8');
        fs_1.default.renameSync(tempFile, configFile);
        return true;
    }
    catch (err) {
        logger_1.log.error('config.write_failed', { error: (0, logger_1.errorMessage)(err) });
        return false;
    }
};
exports.writeConfig = writeConfig;
/**
 * First start of the machine-wide service: carry over the device identity from the locations
 * older versions used. Only fields that cannot redirect the service are taken from
 * user-writable profiles; `server` is trusted only from the SYSTEM profile copy.
 */
function migrateLegacyConfig() {
    if (!process.env.IT_AGENT_DATA_DIR)
        return;
    if (fs_1.default.existsSync(getConfigPath()))
        return;
    const candidates = [];
    candidates.push({ file: path_1.default.join(legacyDirFor(process.env.APPDATA), 'config.json'), trusted: true });
    // IT_AGENT_USERS_DIR exists for tests; on Windows profiles live in %SystemDrive%\Users.
    const usersRoot = process.env.IT_AGENT_USERS_DIR || (process.env.SystemDrive ? `${process.env.SystemDrive}\\Users` : null);
    if (usersRoot && fs_1.default.existsSync(usersRoot)) {
        for (const user of safeReaddir(usersRoot)) {
            candidates.push({
                file: path_1.default.join(usersRoot, user, 'AppData', 'Roaming', LEGACY_DIR_NAME, 'config.json'),
                trusted: false,
            });
        }
    }
    const found = candidates
        .map((c) => ({ ...c, mtime: safeMtime(c.file) }))
        .filter((c) => c.mtime > 0)
        .sort((a, b) => Number(b.trusted) - Number(a.trusted) || b.mtime - a.mtime);
    if (!found.length)
        return;
    const source = found[0];
    try {
        const legacy = JSON.parse(fs_1.default.readFileSync(source.file, 'utf8'));
        const imported = {};
        if ((0, exports.isObjectId)(legacy.device))
            imported.device = legacy.device;
        if ((0, exports.isObjectId)(legacy.factory))
            imported.factory = legacy.factory;
        if ((0, exports.isObjectId)(legacy.part))
            imported.part = legacy.part;
        if (typeof legacy.username === 'string')
            imported.username = legacy.username.slice(0, 100);
        if (source.trusted && (0, exports.isServerUrl)(legacy.server))
            imported.server = legacy.server;
        (0, exports.writeConfig)(imported);
        logger_1.log.info('config.migrated', { from: source.trusted ? 'system-profile' : 'user-profile', fields: Object.keys(imported) });
    }
    catch (err) {
        logger_1.log.warn('config.migration_failed', { error: (0, logger_1.errorMessage)(err) });
    }
}
function safeReaddir(dir) {
    try {
        return fs_1.default.readdirSync(dir);
    }
    catch {
        return [];
    }
}
function safeMtime(file) {
    try {
        return fs_1.default.statSync(file).mtimeMs;
    }
    catch {
        return 0;
    }
}
// Khởi tạo config (KHÔNG overwrite)
const init = () => {
    migrateLegacyConfig();
    const current = (0, exports.readConfig)();
    // nếu đọc lỗi → không làm gì
    if (current === null) {
        logger_1.log.error('config.init_skipped', { reason: 'config unreadable' });
        return;
    }
    const patch = { version: version_1.AGENT_VERSION };
    // An invalid or missing server would make every backend call fail; fall back to the default.
    if (!(0, exports.isServerUrl)(current.server))
        patch.server = exports.DEFAULT_SERVER;
    (0, exports.writeConfig)(patch);
};
exports.init = init;
