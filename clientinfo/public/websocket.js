const { WebSocket, WebSocketServer } = require('ws');
const { exec } = require("child_process");
const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps');
const http = require('http');
const uuidv4 = require('uuid').v4;
// Spinning the http server and the WebSocket server.
const server = http.createServer();
const wsServer = new WebSocketServer({ server });
const port = 8000;
server.listen(port, () => {
  console.log(`WebSocket server is running on port ${port}`);
});
const obj = {
  cpu: '*',
  cpuCache: '*',
  mem: '*',
  memLayout: '*',
  graphics: 'controllers, displays',
  battery: '*',
  osInfo: '*',
  uuid: '*',
  versions: '*',
  diskLayout: '*',
  networkInterfaces: '*',
  networkGatewayDefault: '*',
  networkInterfaceDefault: '*',
  wifiNetworks: '*',
  system: '*',
  bios: '*',
  baseboard: '*',
  chassis: '*',
  audio: '*',
  bluetoothDevices: '*',
  printer: '*',
  usb: '*'
}
// I'm maintaining all active connections in this object
const clients = {};
// I'm maintaining all active users in this object
const users = {};
// User activity history.
let userActivity = [];

let clientMessage = {
  type : String,
  data : Object
}
// Event types
const typesDef = {
  USER_EVENT: 'USER_EVENT',
  CONTENT_CHANGE: 'CONTENT_CHANGE',
  DEVICE_INFO: 'DEVICE_INFO',
  DEVICE_PING: 'DEVICE_PING',
  DEVICE_SHUT_DOWN: 'DEVICE_SHUT_DOWN',
  DEVICE_RESTART: 'DEVICE_RESTART',
  DEVICE_SYSTEM: 'DEVICE_SYSTEM',
  DEVICE_PROGRAM: 'DEVICE_PROGRAM',
}

function broadcastMessage(json) {
  // We are sending the current data to all connected clients
  const data = JSON.stringify(json);

  for(let userId in clients) {
    let client = clients[userId];
    if(client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  };
}

function handleMessage(message, userId) {
  broadcastMessage(message, userId);
}

function handleDisconnect(userId) {
    console.log(`${userId} disconnected.`);
    const json = { type: typesDef.USER_EVENT };
    const username = users[userId]?.username || userId;
    userActivity.push(`${username} left the document`);
    json.data = { users, userActivity };
    delete clients[userId];
    delete users[userId];
    broadcastMessage(json, userId);
}

function createConnection(){
  // A new client connection request received
  wsServer.on('connection', function(connection) {
    // Generate a unique code for every user
    const userId = uuidv4();
    console.log('Recieved a new connection');

    // Store the new connection and handle messages
    clients[userId] = connection;
    console.log(`${userId} connected.`);
    connection.on('message', (message) => {
      let serverMessage = JSON.parse(message);
      console.log('WebSocket message: ' + message.toString());
      // eslint-disable-next-line default-case
      switch (serverMessage.type){
        case typesDef.DEVICE_INFO:
          // help.device((result) => {
          //   clientMessage = {
          //     type : typesDef.DEVICE_INFO,
          //     data : result
          //   }
          //   handleMessage(clientMessage, userId);
          // })
          break;
        case typesDef.DEVICE_PROGRAM:
          getInstalledApps().then(apps => {
            clientMessage.type = typesDef.DEVICE_PROGRAM;
            clientMessage.data = apps;
            handleMessage(clientMessage, userId)
          });
            break;
        case typesDef.DEVICE_SYSTEM:
            si.get(obj)
            .then(system => {
              clientMessage.type = typesDef.DEVICE_SYSTEM;
              clientMessage.data = system;
              handleMessage(clientMessage, userId)
            })
            break;
        case typesDef.DEVICE_PING:
          ping(serverMessage.data, (result) => {
            clientMessage.type = typesDef.DEVICE_PING;
            clientMessage.data = result;
            handleMessage(clientMessage, userId)
          })
          break;
        case typesDef.DEVICE_SHUT_DOWN:
          shutDown();
          break; 
        case typesDef.DEVICE_RESTART: 
          restart();
          break; 
      }
    });
    // User disconnected
    connection.on('close', () => handleDisconnect(userId));
    return userId;
  });
}

function closeConnection() {
  wsServer.close();
}

function shutDown(params) {
  exec("shutdown /s /t 0", (error, stdout, stderr) => {
    if (error) {
      console.error(`Error shutting down: ${error.message}`);
      return;
    }
    console.log(`Shutdown command executed successfully: ${stdout}`);
  });
}

function restart(params) {
  exec("shutdown /r /t 0", (error, stdout, stderr) => {
    if (error) {
      console.error(`Error restarting: ${error.message}`);
      return;
    }
    console.log(`Restart command executed successfully: ${stdout}`);
  });
}

function ping(ip, callback) {
  const pingCommand = `ping ${ip}`;
  exec(`powershell.exe -Command "${pingCommand}"`, (error, stdout, stderr) => {
    if (error) {
      callback(`Error ping : ${stderr}`)
    } else {
      callback(stdout);
    }
  });
}

module.exports = {
  createConnection,
  closeConnection,
  handleMessage,
  clientMessage,
  typesDef
};