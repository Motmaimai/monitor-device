const { desktopCapturer } = require('electron');
const WebSocket = require('ws');
const { mouse, keyboard, Point, Button, Key } = require('@nut-tree-fork/nut-js');

// Cấu hình tốc độ cho nut-js nếu cần
mouse.config.mouseSpeed = 1000; 

let activeWs = null;
let captureInterval = null;

const startRemoteAgent = (serverUrl) => {
  if (activeWs && activeWs.readyState === WebSocket.OPEN) return;

  activeWs = new WebSocket(serverUrl);

  activeWs.on('open', () => {
    console.log('[Remote] Connected to relay server.');

    captureInterval = setInterval(async () => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width: 1280, height: 720 }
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
    }, 200); // 5 FPS
  });

  // --- BỔ SUNG XỬ LÝ SỰ KIỆN ĐIỀU KHIỂN TỪ ADMIN ---
  activeWs.on('message', async (data) => {
    try {
      // Kiểm tra nếu là chuỗi JSON điều khiển
      const event = JSON.parse(data.toString());

      const targetPoint = new Point(event.x, event.y);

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

        case 'keydown':
          // Xử lý phím bấm bàn phím nếu cần (map keycode)
          break;

        default:
          break;
      }
    } catch (e) {
      console.error('[Control Execution Error]:', e.message);
    }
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

module.exports = { 
  startRemoteAgent, 
  stopRemoteAgent
};