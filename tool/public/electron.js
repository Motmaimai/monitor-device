// Module to control the application lifecycle and the native browser window.
const { app, BrowserWindow, protocol, ipcMain, shell, Tray, Menu } = require("electron");
const { WebSocket, WebSocketServer } = require('ws');
const { exec } = require("child_process");
const si = require('systeminformation');
const { getInstalledApps } = require('get-installed-apps')
const path = require("path");
const url = require("url");
const http = require('http');
const uuidv4 = require('uuid').v4;
// ---------------------------------------------------------------------- START WEB SOCKET-----------------------------------------------------------------------------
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

// ------------------------------------SOCKET MODULE----------------------------------------//
// I'm maintaining all active connections in this object
const clients = {};
// I'm maintaining all active users in this object
const users = {};
// The current editor content is maintained here.
let editorContent = null;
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
  DEVICE_PROGRAM: 'DEVICE_PROGRAM',
  DEVICE_SYSTEM: 'DEVICE_SYSTEM',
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
    // Store the new connection and handle messages
    clients[userId] = connection;
    connection.on('message', (message) => {
      let serverMessage = JSON.parse(message);
      // eslint-disable-next-line default-case
      switch (serverMessage.type){
        case typesDef.DEVICE_INFO:
          deviceInfo((result) => {
            clientMessage = {
              type : typesDef.DEVICE_INFO,
              data : result
            }
            handleMessage(clientMessage, userId);
          })
          break;
        case typesDef.DEVICE_SYSTEM:
          systemDevice((result) => {
            clientMessage = {
              type : typesDef.DEVICE_SYSTEM,
              data : result
            }
            handleMessage(clientMessage, userId);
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
          shutdown() 
          break; 
        case typesDef.DEVICE_RESTART: 
          restart();
          break; 
        case typesDef.DEVICE_PROGRAM: 
          programDevice((result) => {
            clientMessage = {
              type : typesDef.DEVICE_PROGRAM,
              data : result
            }
            handleMessage(clientMessage, userId);
          });
          break; 
      }
    });
    // User disconnected
    connection.on('close', () => handleDisconnect(userId));
    return userId;
  });
}
// ------------------------------------END SOCKET MODULE----------------------------------------//

// ------------------------------------ACTION WIN MODULE----------------------------------------//
// Function to shut down the PC
function shutdown() {
  exec("shutdown /s /t 0", (error, stdout, stderr) => {
    if (error) {
      console.error(`Error shutting down: ${error.message}`);
      return;
    }
    console.log(`Shutdown command executed successfully: ${stdout}`);
  });
}

// Function to restart the PC
function restart() {
  exec("shutdown /r /t 0", (error, stdout, stderr) => {
    if (error) {
      console.error(`Error restarting: ${error.message}`);
      return;
    }
    console.log(`Restart command executed successfully: ${stdout}`);
  });
}

// Function to stop the service
function stopService(serviceName) {
  const stopCommand = `Stop-Service -Name ${serviceName}`;
  exec(`powershell.exe -Command "${stopCommand}"`, (error, stdout, stderr) => {
    if (error) {
      console.error(`Error stopping service: ${stderr}`);
    } else {
      console.error(`Service stopped: ${stdout}`);
    }
  });
};

// Function to start the service
function startService (serviceName){
  const startCommand = `Start-Service -Name ${serviceName}`;
  exec(`powershell.exe -Command "${startCommand}"`, (error, stdout, stderr) => {
    if (error) {
      console.error(`Error starting service: ${stderr}`);
    } else {
      console.error(`Service started: ${stdout}`);
    }
  });
};

// Function to check the number of requests accessing a process
function checkProcessRequests(processName){
  // Construct the command to get the tasklist
  const command = `tasklist /FI "IMAGENAME eq ${processName}.exe" /FO CSV`;

  // Execute the command
  exec(command, (error, stdout, stderr) => {
    if (error) {
      console.error(`Error executing command: ${error.message}`);
      return;
    }

    // Parse the CSV output to get the number of requests
    const lines = stdout.split('\n');
    const processInfo = lines[2]; // Assuming the relevant information is in the third line

    if (processInfo) {
      const fields = processInfo.split(',');
      const requests = parseInt(fields[4], 10); // Assuming the number of requests is in the fifth column

      console.log(`Number of requests for ${processName}: ${requests}`);
    } else {
      console.log(`Process ${processName} not found.`);
    }
  });
}

function ping(ip, callback){
  const pingCommand = `ping ${ip}`;
  exec(`powershell.exe -Command "${pingCommand}"`, (error, stdout, stderr) => {
    if (error) {
      callback(`Error ping : ${stderr}`)
    } else {
      callback(stdout);
    }
  });
}
// ------------------------------------END ACTION WIN MODULE---------------------------------------- //

// ------------------------------------CORE HELD MODULE---------------------------------------- //
function systemDevice(callback){
  si.get(obj)
  .then(data => {
    callback(data);
  });
}

function programDevice(callback) {
  getInstalledApps().then((data) => {
    callback(data);
  });
}

function deviceInfo(callback) {
  si.get(obj)
  .then(system => {
    // get all program
    getInstalledApps().then((program) => {
      callback({
        system: system,
        program: program
      });
    });
  });
}
// ------------------------------------END CORE HELD---------------------------------------- //

function initFunction() {
  createConnection();
}

initFunction();

// ---------------------------------------------------------------------- START WINDOW-----------------------------------------------------------------------------------
// Create the native browser window.
function createWindow() {
  // Create a tray icon
  let tray = new Tray(path.join(__dirname, 'tray-icon.png'));
  
  // Create a main window
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    
    // Set the path of an additional "preload" script that can be used to
    // communicate between node-land and browser-land.
    webPreferences: {
      // preload: path.join(__dirname, "preload.js"),
      nodeIntegration: true,
      contextIsolation: false,
     
    },
    show: false
  });
  mainWindow.setIcon(path.join(__dirname, 'logo192.png'));
  // Hide the main window instead of closing it
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
  
  splash = new BrowserWindow({ width: 810, height: 610, transparent: true, frame: false, alwaysOnTop: true });
  splash.loadURL(`file://${__dirname}/splash.html`);
  // In production, set the initial browser path to the local bundle generated
  // by the Create React App build process.
  // In development, set it to localhost to allow live/hot-reloading.
  const appURL = app.isPackaged
    ? url.format({
        pathname: path.join(__dirname, "index.html"),
        protocol: "file:",
        slashes: true,
      })
    : "http://localhost:3000";
  mainWindow.loadURL(appURL);
  mainWindow.setMenu(null)

  ipcMain.on('async-operation-complete', () => {
    // Close the splash screen and show the main window
    splash.destroy();
    mainWindow.show();
  });

  // Automatically open Chrome's DevTools in development mode.
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }
  // Set action in tray menu
  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open App',
      click: () => {
        mainWindow.show();
      }
    },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setToolTip('IT Activity Monitor');
  tray.setContextMenu(contextMenu);
  // Show the window when the tray icon is clicked
  tray.on('click', () => {
    mainWindow.show();
  });

  // Show the window when the tray icon is double-clicked
  tray.on('double-click', () => {
    mainWindow.show();
  });
}
 
// Setup a local proxy to adjust the paths of requested files when loading
// them from the local production bundle (e.g.: local fonts, etc...).
function setupLocalFilesNormalizerProxy() {
  protocol.registerHttpProtocol(
    "file",
    (request, callback) => {
      const url = request.url.substr(8);
      callback({ path: path.normalize(`${__dirname}/${url}`) });
    },
    (error) => {
      if (error) console.error("Failed to register protocol");
    },
  );
}
 
// This method will be called when Electron has finished its initialization and
// is ready to create the browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  setupLocalFilesNormalizerProxy();
  createWindow();

  ipcMain.on('open-external-link', (event, url) => {
    // Open the URL in the default web browser
    shell.openExternal(url);
  });

  app.on("activate", function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
 
// Quit when all windows are closed, except on macOS.
// There, it's common for applications and their menu bar to stay active until
// the user quits  explicitly with Cmd + Q.
app.on("window-all-closed", function () {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
 
// If your app has no need to navigate or only needs to navigate to known pages,
// it is a good idea to limit navigation outright to that known scope,
// disallowing any other kinds of navigation.
const allowedNavigationDestinations = "https://my-electron-app.com";
app.on("web-contents-created", (event, contents) => {
  contents.on("will-navigate", (event, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
 
    if (!allowedNavigationDestinations.includes(parsedUrl.origin)) {
      event.preventDefault();
    }
  });
});
 
// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.