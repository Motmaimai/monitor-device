import { createLocalServer } from './api/localServer';
import { readConfig } from './config/agentConfig';

const PORT = process.env.AGENT_PORT || 4040; // Cổng nội bộ để UI/Electron giao tiếp với service

export function bootstrap() {
  const app = createLocalServer();

  app.listen(PORT, () => {
    console.log(`[Agent Service] Running locally on http://localhost:${PORT}`);
  });
}