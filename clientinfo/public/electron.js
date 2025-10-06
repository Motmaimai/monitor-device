// Module to control the application lifecycle and the native browser window.
const { app, BrowserWindow, protocol, ipcMain, shell, screen  } = require("electron");
const { autoUpdater } = require("electron-updater");
const os = require('os');
const path = require("path");
const url = require("url");

let mainWindow;

// Create the native browser window.
function createWindow() {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize

  const winWidth = 600
  const winHeight = 800

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: screenWidth - winWidth,   // right edge
    y: screenHeight - winHeight, // bottom edge
    // Set the path of an additional "preload" script that can be used to
    // communicate between node-land and browser-land.
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: true,
      contextIsolation: false,
     
    },
    show: false,
  });
  mainWindow.setIcon(path.join(__dirname, 'logo192.png'));

  splash = new BrowserWindow({ width: 405, height: 305, transparent: true, frame: false, alwaysOnTop: true });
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

    // Check updates once the app is ready
  autoUpdater.checkForUpdatesAndNotify();

  ipcMain.on('async-operation-complete', () => {
    // Close the splash screen and show the main window
    splash.destroy();
    mainWindow.show();
  });

  ipcMain.handle('information-computer', async (event, args) => {
    const networkInterfaces = os.networkInterfaces();
    let localIp = null;

    for (const interfaceName in networkInterfaces) {
      const networkInterface = networkInterfaces[interfaceName];
      for (const details of networkInterface) {
          // Check for IPv4 address that is not internal (loopback)
          if (details.family === 'IPv4' && !details.internal) {
              localIp = details.address;
              // Assuming the first non-internal IPv4 address is the desired local IP
          }
      }
    }
    return {
      localIp : localIp,
    }; 
  });

  // Automatically open Chrome's DevTools in development mode.
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }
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

// Auto Update Events
autoUpdater.on("update-available", () => {
  mainWindow.webContents.send("update_available");
});

autoUpdater.on("update-downloaded", () => {
  mainWindow.webContents.send("update_downloaded");
  autoUpdater.quitAndInstall();
});