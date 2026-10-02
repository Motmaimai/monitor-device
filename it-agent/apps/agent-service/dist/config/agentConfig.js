"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.init = exports.writeConfig = exports.readConfig = void 0;
exports.getConfigPath = getConfigPath;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const os_1 = __importDefault(require("os"));
function getConfigPath() {
    try {
        // 1. Thử lấy từ Electron app nếu chạy trong app chính
        const electron = require('electron');
        if (electron && electron.app) {
            return path_1.default.join(electron.app.getPath('userData'), 'config.json');
        }
    }
    catch (e) {
        // Bỏ qua nếu không có môi trường Electron
    }
    // 2. Dự phòng chuẩn khi chạy bằng node.exe độc lập
    const appDataPath = process.env.APPDATA ||
        (process.platform === 'darwin'
            ? path_1.default.join(os_1.default.homedir(), 'Library', 'Application Support')
            : path_1.default.join(os_1.default.homedir(), '.config'));
    return path_1.default.join(appDataPath, 'it-agent-service', 'config.json');
}
const readConfig = () => {
    try {
        const configFile = getConfigPath();
        if (!configFile)
            return null;
        if (!fs_1.default.existsSync(configFile)) {
            return {};
        }
        const raw = fs_1.default.readFileSync(configFile, 'utf8');
        if (!raw)
            return {};
        return JSON.parse(raw);
    }
    catch (err) {
        console.error('❌ Read config error:', err.message);
        return null;
    }
};
exports.readConfig = readConfig;
const writeConfig = (data = {}) => {
    try {
        const configFile = getConfigPath();
        if (!configFile)
            return false;
        // ➕ Tự động tạo thư mục cha nếu chưa tồn tại (Tránh lỗi ENOENT khi chạy node.exe độc lập)
        const dirPath = path_1.default.dirname(configFile);
        if (!fs_1.default.existsSync(dirPath)) {
            fs_1.default.mkdirSync(dirPath, { recursive: true });
        }
        const oldConfig = (0, exports.readConfig)();
        // ❗ Nếu đọc lỗi → không ghi đè
        if (oldConfig === null) {
            console.error('❌ Skip writeConfig vì readConfig lỗi');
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
                console.warn('⚠️ Backup config failed:', e.message);
            }
        }
        // ✅ ghi file an toàn (atomic write)
        const tempFile = configFile + '.tmp';
        fs_1.default.writeFileSync(tempFile, JSON.stringify(newConfig, null, 2), 'utf8');
        fs_1.default.renameSync(tempFile, configFile);
        return true;
    }
    catch (err) {
        console.error('❌ Write config error:', err.message);
        return false;
    }
};
exports.writeConfig = writeConfig;
// Khởi tạo config (KHÔNG overwrite)
const init = () => {
    try {
        const current = (0, exports.readConfig)();
        // nếu đọc lỗi → không làm gì
        if (current === null) {
            console.error('❌ Init skipped vì readConfig lỗi');
            return;
        }
        // nếu chưa có file → tạo mới với default
        if (Object.keys(current).length === 0) {
            (0, exports.writeConfig)({
                server: 'http://100.100.155.248:8000',
                version: '1.2.5',
            });
            return;
        }
        // nếu thiếu server → bổ sung
        if (!current.server) {
            (0, exports.writeConfig)({
                server: 'http://100.100.155.248:8000',
            });
        }
        // update version nếu khác (KHÔNG đụng config khác)
        (0, exports.writeConfig)({
            version: '1.2.5',
        });
    }
    catch (err) {
        console.error('❌ init config failed:', err.message);
    }
};
exports.init = init;
