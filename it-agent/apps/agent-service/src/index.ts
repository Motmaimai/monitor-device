import { createLocalServer } from './api/localServer';
import { init } from './config/agentConfig';
import { initCronJobs, registerDeviceIfNeeded } from './services/backgroundService';
import * as cp from 'child_process';

// ==========================================
// GLOBAL MONKEY PATCH: Tự động ẩn cửa sổ CMD/PowerShell 
// cho toàn bộ dự án và mọi thư viện node_modules
// ==========================================

// 1. Patch các hàm không đồng bộ (Async)
const originalSpawn = cp.spawn;
(cp as any).spawn = function (command: string, args: any, options: any) {
    if (typeof args === 'object' && !Array.isArray(args) && options === undefined) {
        options = args;
        args = undefined;
    }
    options = options || {};
    options.windowsHide = true;
    return originalSpawn.call(this, command, args, options);
};

const originalExec = cp.exec;
(cp as any).exec = function (command: string, options: any, callback: any) {
    if (typeof options === 'function') {
        callback = options;
        options = {};
    }
    options = options || {};
    options.windowsHide = true;
    return originalExec.call(this, command, options, callback);
};

const originalExecFile = cp.execFile;
(cp as any).execFile = function (file: string, args: any, options: any, callback: any) {
    if (typeof args === 'function') {
        callback = args;
        args = [];
        options = {};
    } else if (typeof options === 'function') {
        callback = options;
        options = {};
    }
    options = options || {};
    options.windowsHide = true;
    return originalExecFile.call(this, file, args, options, callback);
};

// 2. Patch các hàm đồng bộ (Sync) - Thường được dùng bởi systeminformation và các gói khác
const originalSpawnSync = cp.spawnSync;
(cp as any).spawnSync = function (command: string, args: any, options: any) {
    options = options || {};
    options.windowsHide = true;
    return originalSpawnSync.call(this, command, args, options);
};

const originalExecSync = cp.execSync;
(cp as any).execSync = function (command: string, options: any) {
    options = options || {};
    options.windowsHide = true;
    return originalExecSync.call(this, command, options);
};

const PORT = 54321; 

const app = createLocalServer();

app.listen(PORT, async () => {
  try {
    init();
    
    console.log(`[INIT] Agent Local API Server đang chạy tại: http://localhost:${PORT}`);

    await registerDeviceIfNeeded();

    initCronJobs();

  } catch (err: any) {
    console.error('❌ Lỗi khởi động agent-service:', err.message);
  }
});