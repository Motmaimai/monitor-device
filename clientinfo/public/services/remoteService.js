const { app, desktopCapturer, BrowserWindow, screen } = require('electron');
const WebSocket = require('ws');
const { mouse, Point, Button } = require('@nut-tree-fork/nut-js');
const path = require("path");

mouse.config.mouseSpeed = 1000; 

let activeWs = null;
let captureInterval = null;

const startRemoteAgent = (serverUrl) => {
  if (activeWs && activeWs.readyState === WebSocket.OPEN) return;

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width: nativeWidth, height: nativeHeight } = primaryDisplay.size;
  console.log(`[Remote] Target screen resolution: ${nativeWidth}x${nativeHeight}`);

  activeWs = new WebSocket(serverUrl);

  activeWs.on('open', () => {
    console.log('[Remote] Connected to relay server.');

    // Luồng gửi hình ảnh màn hình (5 FPS)
    captureInterval = setInterval(async () => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: nativeWidth, height: nativeHeight }
        });

        if (sources.length > 0) {
          const imageBuffer = sources[0].thumbnail.toJPEG(60);
          if (activeWs && activeWs.readyState === WebSocket.OPEN) {
            activeWs.send(imageBuffer);
          }
        }
      } catch (err) {
        console.error('[Remote Capture Error]:', err.message);
      }
    }, 200);
  });

  // --- XỬ LÝ SỰ KIỆN NHẬN MESSAGE TỪ SERVER (ĐIỀU KHIỂN HOẶC CHAT) ---
  activeWs.on('message', async (data, isBinary) => {
    try {
      if (isBinary) return;

      const event = JSON.parse(data.toString());
      // 1. Nếu có tin nhắn chat từ Admin -> Tạo hoặc mở cửa sổ chat popup
      if (event.type === 'chat') {
        console.log('Chat received:', event.message);

        // Kiểm tra xem đã có cửa sổ chat nào đang mở chưa, nếu chưa thì tạo mới
        let chatWindow = BrowserWindow.getAllWindows().find(win => {
          // Lọc cửa sổ dựa vào tên hoặc URL nếu cần, ở đây ta check đơn giản hoặc quản lý biến global
          return win.webContents.getURL().includes('chat'); 
        });

        if (!chatWindow || chatWindow.isDestroyed()) {
          chatWindow = new BrowserWindow({
            width: 360,
            height: 480,
            alwaysOnTop: true,
            frame: true,
            resizable: false,
            webPreferences: {
              preload: path.join(__dirname, "../preload-chat.js"),
              contextIsolation: true,
              nodeIntegration: false,
            }
          });

          chatWindow.loadURL('http://localhost:3000/#/chat'); 

          if (!app.isPackaged) {
            chatWindow.loadURL('http://localhost:3000/#/chat');
          } else {
            const chatIndexPath = `file://${path.join(process.resourcesPath, "app.asar", "build", "index.html")}#/chat`;
            chatWindow.loadURL(chatIndexPath);
          }

          chatWindow.setMenu(null);
        } else {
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
      const targetPoint = new Point(Math.round(event.x * dpiScale), Math.round(event.y * dpiScale));

      switch (event.action) {
        case 'mousemove':
          await mouse.setPosition(targetPoint);
          break;
        case 'click':
          await mouse.setPosition(targetPoint);
          await mouse.click(Button.LEFT);
          break;
        case 'rightclick':
          await mouse.setPosition(targetPoint);
          await mouse.click(Button.RIGHT);
          break;
        case 'doubleclick':
          await mouse.setPosition(targetPoint);
          await mouse.doubleClick(Button.LEFT);
          break;
        case 'mousedown':
          await mouse.setPosition(targetPoint);
          await mouse.pressButton(Button.LEFT);
          break;
        case 'mouseup':
          await mouse.setPosition(targetPoint);
          await mouse.releaseButton(Button.LEFT);
          break;
        case 'scroll':
          if (event.direction === 'down') {
            await mouse.scrollDown(event.amount || 50);
          } else {
            await mouse.scrollUp(event.amount || 50);
          }
          break;
        default:
          break;
      }
    } catch (e) {}
  });

  activeWs.on('close', () => {
    console.log('[Remote] Connection closed.');
    stopRemoteAgent();
  });

  activeWs.on('error', (err) => {
    console.error('[Remote WS Error]:', err.message);
  });
};

const stopRemoteAgent = () => {
  if (captureInterval) {
    clearInterval(captureInterval);
    captureInterval = null;
  }
  if (activeWs) {
    try {
      activeWs.terminate();
    } catch (e) {}
    activeWs = null;
  }
  console.log('[Remote] Agent stopped.');
};

// Hàm hỗ trợ gửi ngược tin nhắn chat từ user qua WebSocket đang active
const sendChatFromUser = (text) => {
  if (activeWs && activeWs.readyState === WebSocket.OPEN) {
    activeWs.send(JSON.stringify({ type: 'chat', sender: 'user', message: text }));
  }
};

module.exports = { 
  startRemoteAgent, 
  stopRemoteAgent,
  sendChatFromUser
};