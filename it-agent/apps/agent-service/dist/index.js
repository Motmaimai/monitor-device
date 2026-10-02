"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const localServer_1 = require("./api/localServer");
const agentConfig_1 = require("./config/agentConfig");
const backgroundService_1 = require("./services/backgroundService");
const cp = __importStar(require("child_process"));
// Ép ẩn toàn bộ cửa sổ CMD/PowerShell ngầm cho mọi tiến trình gọi từ Node.js hoặc thư viện ngoài
const originalSpawn = cp.spawn;
cp.spawn = function (command, args, options) {
    if (typeof args === 'object' && !Array.isArray(args) && options === undefined) {
        options = args;
        args = undefined;
    }
    options = options || {};
    options.windowsHide = true;
    return originalSpawn.call(this, command, args, options);
};
const originalExec = cp.exec;
cp.exec = function (command, options, callback) {
    if (typeof options === 'function') {
        callback = options;
        options = {};
    }
    options = options || {};
    options.windowsHide = true;
    return originalExec.call(this, command, options, callback);
};
// --- Phần code khởi chạy dịch vụ chính của bạn tiếp tục ở đây ---
const PORT = 54321;
const app = (0, localServer_1.createLocalServer)();
app.listen(PORT, async () => {
    try {
        (0, agentConfig_1.init)();
        console.log(`[INIT] Agent Local API Server đang chạy tại: http://localhost:${PORT}`);
        await (0, backgroundService_1.registerDeviceIfNeeded)();
        (0, backgroundService_1.initCronJobs)();
    }
    catch (err) {
        console.error('❌ Lỗi khởi động agent-service:', err.message);
    }
});
