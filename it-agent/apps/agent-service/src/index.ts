import './hideChildProcessWindows';   // patch toàn cục, đã xử lý mọi trường hợp
import { createLocalServer } from './api/localServer';
import { publish } from './api/events';
import { init, getConfigPath } from './config/agentConfig';
import { initCronJobs, stopCronJobs } from './services/backgroundService';
import { initStates, stopWatchers } from './services/systemService';
import { startUsbService, stopUsbService } from './services/usbService';
import { AGENT_VERSION, LOCAL_PORT, PROTOCOL_VERSION } from './version';
import { log, errorMessage } from './utils/logger';

const PORT = Number(process.env.IT_AGENT_PORT) || LOCAL_PORT;
init(); // Repair/create configuration before any HTTP request or background job.

log.info('service.starting', { version: AGENT_VERSION, protocol: PROTOCOL_VERSION, pid: process.pid, config: getConfigPath() });

const app = createLocalServer();
const server = app.listen(PORT);

server.on('listening', () => {
  log.info('service.listening', { port: PORT });
  initStates().catch((err) => log.error('policy.restore_failed', { error: errorMessage(err) }));
  startUsbService();
  initCronJobs();
});

// EADDRINUSE: another agent instance already owns the port (e.g. a copy started by an older
// desktop version). Exit non-zero so the service host records the failure instead of a second
// copy running without its API.
server.on('error', (err: NodeJS.ErrnoException) => {
  log.error('service.listen_failed', { port: PORT, code: err.code, error: err.message });
  process.exit(err.code === 'EADDRINUSE' ? 3 : 1);
});

let stopping = false;
const shutdown = (signal: string) => {
  if (stopping) return;
  stopping = true;
  log.info('service.stopping', { signal });
  publish({ type: 'status', reason: 'stopping' });
  stopCronJobs();
  stopWatchers();
  stopUsbService();
  server.close(() => process.exit(0));
  // Open event streams keep the server from closing; do not hang the service stop.
  setTimeout(() => process.exit(0), 3000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGBREAK', () => shutdown('SIGBREAK'));

process.on('unhandledRejection', (reason) => {
  log.error('process.unhandled_rejection', { error: errorMessage(reason) });
});
process.on('uncaughtException', (err) => {
  // State may be inconsistent: log and exit so the service host restarts the agent cleanly.
  log.error('process.uncaught_exception', { error: err.message, stack: err.stack });
  process.exit(1);
});
