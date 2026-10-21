import './hideChildProcessWindows';   // patch toàn cục, đã xử lý mọi trường hợp
import { createLocalServer } from './api/localServer';
import { init } from './config/agentConfig';
import { initCronJobs, registerDeviceIfNeeded } from './services/backgroundService';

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