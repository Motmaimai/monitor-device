"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bootstrap = bootstrap;
const localServer_1 = require("./api/localServer");
const PORT = process.env.AGENT_PORT || 4040; // Cổng nội bộ để UI/Electron giao tiếp với service
function bootstrap() {
    const app = (0, localServer_1.createLocalServer)();
    app.listen(PORT, () => {
        console.log(`[Agent Service] Running locally on http://localhost:${PORT}`);
    });
}
