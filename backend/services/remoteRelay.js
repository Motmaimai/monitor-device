const WebSocket = require('ws'); 

// Lưu trữ các kết nối theo deviceId
const agents = new Map(); // deviceId -> ws socket của Agent
const admins = new Map(); // deviceId -> Set các ws socket của Admin đang remote

function setupRemoteRelay(server) {
  const wss = new WebSocket.Server({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlParams = new URL(request.url, `http://${request.headers.host}`);
    const pathname = urlParams.pathname;
    const deviceId = urlParams.searchParams.get('deviceId');
    const clientType = urlParams.searchParams.get('type'); // 'agent' hoặc 'admin'

    if (!deviceId) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, { deviceId, clientType });
    });
  });

  wss.on('connection', (ws, { deviceId, clientType }) => {
    console.log(`[Remote Relay] Connected: Type=${clientType}, DeviceId=${deviceId}`);

    if (clientType === 'agent') {
      agents.set(deviceId, ws);

      // Nhận khung hình ảnh (binary JPEG) từ Agent -> Broadcast cho tất cả Admin đang xem thiết bị này
      ws.on('message', (message, isBinary) => {
        if (admins.has(deviceId)) {
          for (const adminWs of admins.get(deviceId)) {
            if (adminWs.readyState === WebSocket.OPEN) {
              adminWs.send(message, { binary: isBinary });
            }
          }
        }
      });

      ws.on('close', () => {
        agents.delete(deviceId);
        console.log(`[Remote Relay] Agent disconnected: ${deviceId}`);
      });

    } else if (clientType === 'admin') {
      if (!admins.has(deviceId)) {
        admins.set(deviceId, new Set());
      }
      admins.get(deviceId).add(ws);

      ws.on('message', (message, isBinary) => {
        if (clientType === 'admin') {
          const agentWs = agents.get(deviceId);
          if (agentWs && agentWs.readyState === WebSocket.OPEN) {
            agentWs.send(message, { binary: isBinary });
          }
        } else if (clientType === 'agent') {
          if (admins.has(deviceId)) {
            for (const adminWs of admins.get(deviceId)) {
              if (adminWs.readyState === WebSocket.OPEN) {
                adminWs.send(message, { binary: isBinary });
              }
            }
          }
        }
      });

      ws.on('close', () => {
        if (admins.has(deviceId)) {
          admins.get(deviceId).delete(ws);
          if (admins.get(deviceId).size === 0) {
            admins.delete(deviceId);
          }
        }
        console.log(`[Remote Relay] Admin disconnected from device: ${deviceId}`);
      });
    }
  });
}

module.exports = { setupRemoteRelay };