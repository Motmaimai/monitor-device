"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("./hideChildProcessWindows"); // patch toàn cục, đã xử lý mọi trường hợp
const localServer_1 = require("./api/localServer");
const events_1 = require("./api/events");
const agentConfig_1 = require("./config/agentConfig");
const backgroundService_1 = require("./services/backgroundService");
const systemService_1 = require("./services/systemService");
const usbService_1 = require("./services/usbService");
const version_1 = require("./version");
const logger_1 = require("./utils/logger");
const PORT = Number(process.env.IT_AGENT_PORT) || version_1.LOCAL_PORT;
logger_1.log.info('service.starting', { version: version_1.AGENT_VERSION, protocol: version_1.PROTOCOL_VERSION, pid: process.pid, config: (0, agentConfig_1.getConfigPath)() });
const app = (0, localServer_1.createLocalServer)();
const server = app.listen(PORT);
server.on('listening', () => {
    logger_1.log.info('service.listening', { port: PORT });
    (0, agentConfig_1.init)();
    (0, systemService_1.initStates)().catch((err) => logger_1.log.error('policy.restore_failed', { error: (0, logger_1.errorMessage)(err) }));
    (0, usbService_1.startUsbService)();
    (0, backgroundService_1.initCronJobs)();
});
// EADDRINUSE: another agent instance already owns the port (e.g. a copy started by an older
// desktop version). Exit non-zero so the service host records the failure instead of a second
// copy running without its API.
server.on('error', (err) => {
    logger_1.log.error('service.listen_failed', { port: PORT, code: err.code, error: err.message });
    process.exit(err.code === 'EADDRINUSE' ? 3 : 1);
});
let stopping = false;
const shutdown = (signal) => {
    if (stopping)
        return;
    stopping = true;
    logger_1.log.info('service.stopping', { signal });
    (0, events_1.publish)({ type: 'status', reason: 'stopping' });
    (0, backgroundService_1.stopCronJobs)();
    (0, systemService_1.stopWatchers)();
    (0, usbService_1.stopUsbService)();
    server.close(() => process.exit(0));
    // Open event streams keep the server from closing; do not hang the service stop.
    setTimeout(() => process.exit(0), 3000).unref();
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGBREAK', () => shutdown('SIGBREAK'));
process.on('unhandledRejection', (reason) => {
    logger_1.log.error('process.unhandled_rejection', { error: (0, logger_1.errorMessage)(reason) });
});
process.on('uncaughtException', (err) => {
    // State may be inconsistent: log and exit so the service host restarts the agent cleanly.
    logger_1.log.error('process.uncaught_exception', { error: err.message, stack: err.stack });
    process.exit(1);
});
