"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("./hideChildProcessWindows"); // patch toàn cục, đã xử lý mọi trường hợp
const localServer_1 = require("./api/localServer");
const agentConfig_1 = require("./config/agentConfig");
const backgroundService_1 = require("./services/backgroundService");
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
