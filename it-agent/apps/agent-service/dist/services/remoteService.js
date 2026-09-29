"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendChatFromUser = exports.stopRemoteAgent = exports.startRemoteAgent = void 0;
const electron_1 = require("electron");
const ws_1 = __importDefault(require("ws"));
const nut_js_1 = require("@nut-tree-fork/nut-js");
const path_1 = __importDefault(require("path"));
nut_js_1.mouse.config.mouseSpeed = 1000;
let activeWs = null;
let captureInterval = null;
const startRemoteAgent = (serverUrl) => {
    if (activeWs && activeWs.readyState === ws_1.default.OPEN)
        return;
    const primaryDisplay = electron_1.screen.getPrimaryDisplay();
    const { width: nativeWidth, height: nativeHeight } = primaryDisplay.size;
    console.log(`[Remote] Target screen resolution: ${nativeWidth}x${nativeHeight}`);
    activeWs = new ws_1.default(serverUrl);
    activeWs.on('open', () => {
        console.log('[Remote] Connected to relay server.');
        // Luồng gửi hình ảnh màn hình (5 FPS)
        captureInterval = setInterval(async () => {
            try {
                const sources = await electron_1.desktopCapturer.getSources({
                    types: ['screen'],
                    thumbnailSize: { width: nativeWidth, height: nativeHeight }
                });
                if (sources.length > 0) {
                    const imageBuffer = sources[0].thumbnail.toJPEG(60);
                    if (activeWs && activeWs.readyState === ws_1.default.OPEN) {
                        activeWs.send(imageBuffer);
                    }
                }
            }
            catch (err) {
                console.error('[Remote Capture Error]:', err.message);
            }
        }, 200);
    });
    // --- XỬ LÝ SỰ KIỆN NHẬN MESSAGE TỪ SERVER (ĐIỀU KHIỂN HOẶC CHAT) ---
    activeWs.on('message', async (data, isBinary) => {
        try {
            if (isBinary)
                return;
            const event = JSON.parse(data.toString());
            // 1. Nếu có tin nhắn chat từ Admin -> Tạo hoặc mở cửa sổ chat popup
            if (event.type === 'chat') {
                console.log('Chat received:', event.message);
                // Kiểm tra xem đã có cửa sổ chat nào đang mở chưa, nếu chưa thì tạo mới
                let chatWindow = electron_1.BrowserWindow.getAllWindows().find(win => {
                    return win.webContents.getURL().includes('chat');
                });
                if (!chatWindow || chatWindow.isDestroyed()) {
                    chatWindow = new electron_1.BrowserWindow({
                        width: 360,
                        height: 480,
                        alwaysOnTop: true,
                        frame: true,
                        resizable: false,
                        webPreferences: {
                            preload: path_1.default.join(__dirname, "../preload-chat.js"),
                            contextIsolation: true,
                            nodeIntegration: false,
                        }
                    });
                    if (!electron_1.app.isPackaged) {
                        chatWindow.loadURL('http://localhost:3000/#/chat');
                    }
                    else {
                        const chatIndexPath = `file://${path_1.default.join(process.resourcesPath, "app.asar", "build", "index.html")}#/chat`;
                        chatWindow.loadURL(chatIndexPath);
                    }
                    chatWindow.setMenu(null);
                }
                else {
                    chatWindow.focus();
                }
                // Sau khi cửa sổ đã sẵn sàng, gửi nội dung tin nhắn vào webContents của cửa sổ chat đó
                setTimeout(() => {
                    if (chatWindow && !chatWindow.isDestroyed()) {
                        chatWindow.webContents.send('receive-chat-from-admin', event.message);
                    }
                }, 500);
                return;
            }
            // 2. Xử lý sự kiện điều khiển chuột/phím
            const dpiScale = primaryDisplay.scaleFactor || 1.0;
            const targetPoint = new nut_js_1.Point(Math.round(event.x * dpiScale), Math.round(event.y * dpiScale));
            switch (event.action) {
                case 'mousemove':
                    await nut_js_1.mouse.setPosition(targetPoint);
                    break;
                case 'click':
                    await nut_js_1.mouse.setPosition(targetPoint);
                    await nut_js_1.mouse.click(nut_js_1.Button.LEFT);
                    break;
                case 'rightclick':
                    await nut_js_1.mouse.setPosition(targetPoint);
                    await nut_js_1.mouse.click(nut_js_1.Button.RIGHT);
                    break;
                case 'doubleclick':
                    await nut_js_1.mouse.setPosition(targetPoint);
                    await nut_js_1.mouse.doubleClick(nut_js_1.Button.LEFT);
                    break;
                case 'mousedown':
                    await nut_js_1.mouse.setPosition(targetPoint);
                    await nut_js_1.mouse.pressButton(nut_js_1.Button.LEFT);
                    break;
                case 'mouseup':
                    await nut_js_1.mouse.setPosition(targetPoint);
                    await nut_js_1.mouse.releaseButton(nut_js_1.Button.LEFT);
                    break;
                case 'scroll':
                    if (event.direction === 'down') {
                        await nut_js_1.mouse.scrollDown(event.amount || 50);
                    }
                    else {
                        await nut_js_1.mouse.scrollUp(event.amount || 50);
                    }
                    break;
                default:
                    break;
            }
        }
        catch (e) { }
    });
    activeWs.on('close', () => {
        console.log('[Remote] Connection closed.');
        (0, exports.stopRemoteAgent)();
    });
    activeWs.on('error', (err) => {
        console.error('[Remote WS Error]:', err.message);
    });
};
exports.startRemoteAgent = startRemoteAgent;
const stopRemoteAgent = () => {
    if (captureInterval) {
        clearInterval(captureInterval);
        captureInterval = null;
    }
    if (activeWs) {
        try {
            activeWs.terminate();
        }
        catch (e) { }
        activeWs = null;
    }
    console.log('[Remote] Agent stopped.');
};
exports.stopRemoteAgent = stopRemoteAgent;
// Hàm hỗ trợ gửi ngược tin nhắn chat từ user qua WebSocket đang active
const sendChatFromUser = (text) => {
    if (activeWs && activeWs.readyState === ws_1.default.OPEN) {
        activeWs.send(JSON.stringify({ type: 'chat', sender: 'user', message: text }));
    }
};
exports.sendChatFromUser = sendChatFromUser;
