// ❗ Override luôn dialog của Electron
try {
  const { dialog } = require("electron");
  dialog.showErrorBox = () => {};
} catch (e) {}

// Module to control the application lifecycle and the native browser window.
const { app, BrowserWindow, protocol, ipcMain, shell, screen, Tray, Menu ,powerMonitor } = require("electron");
const { autoUpdater } = require("electron-updater");
const si = require('systeminformation');
const path = require("path");
const { exec, execSync } = require("child_process");
const { readConfig, writeConfig } = require("./config");
const { writeFileSync } = require("fs");
const axios = require('axios');

let mainWindow;
let isQuittingForUpdate = false;

// ⚠️ PHẢI ĐẶT TRƯỚC MỌI THỨ
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-compositing');
app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-dev-shm-usage');
app.commandLine.appendSwitch('no-sandbox');

app.disableHardwareAcceleration();

const IDLE_THRESHOLD = 1800;
let isForcedToShow = false;

const monitorUserActivity = () => {
  // Lắng nghe trạng thái idle của máy tính
  powerMonitor.on('lock-screen', () => {
    console.log('Màn hình đã được khóa.');
  });

  // Kiểm tra định kỳ bằng setInterval hoặc cron
  setInterval(() => {
    const idleTime = powerMonitor.getSystemIdleTime();
    
    if (idleTime >= IDLE_THRESHOLD) {
      console.log('Máy tính đã ở trạng thái idle quá 30 phút. Đang khóa...');
      lockWindows();
    }
  }, 60000); // Kiểm tra mỗi 1 phút
  
};

const lockWindows = () => {
  exec('rundll32.exe user32.dll,LockWorkStation');
};

const isPasswordNotSet = () => {
  try {
    let hasProtection = false;

    // 1. Kiểm tra Auto Logon
    try {
      const autoLogin = execSync(
        'reg query "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" /v AutoAdminLogon',
        { encoding: 'utf8' }
      );

      if (/\b0\b/.test(autoLogin)) {
        hasProtection = true;
      }
    } catch {}

    // 2. Kiểm tra Password Last Set
    try {
      const userInfo = execSync(
        `net user ${process.env.USERNAME}`,
        { encoding: 'utf8' }
      );

      const match = userInfo.match(/Password last set\s+(.*)/i);

      if (
        match &&
        match[1] &&
        match[1].trim() &&
        !/never/i.test(match[1])
      ) {
        hasProtection = true;
      }
    } catch {}

    // 3. Kiểm tra Windows Hello / Passwordless
    try {
      const passwordless = execSync(
        'reg query "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\PasswordLess\\Device"',
        { encoding: 'utf8' }
      );

      if (
        /DevicePasswordLessBuildVersion/i.test(passwordless)
      ) {
        hasProtection = true;
      }
    } catch {}

    // Không tìm thấy bất kỳ dấu hiệu bảo vệ nào
    return !hasProtection;
  } catch {
    return false;
  }
};

const setSystemPassword = (newPassword) => {
  // Chỉ đặt mật khẩu nếu máy chưa có mật khẩu
  try {
    console.log('Phát hiện máy chưa có mật khẩu, đang thiết lập...');
    execSync(`net user %USERNAME% ${newPassword}`);
    console.log('Đã đặt mật khẩu thành công.');
    return true;
  } catch (err) {
    console.error('Không thể đặt mật khẩu (Cần quyền Admin):', err.message);
    return false;
  }
};

const createTaskScheduler = () => {
  
  const old = "ITTeamTrackingToolStart";

  exec(`schtasks /Query /TN "${old}"`, (err) => {
    if (!err) {
      const ps = `Start-Process schtasks -Verb RunAs -ArgumentList '/Delete /TN "${old}" /F'`;
      exec(`powershell -Command "${ps}"`, (error) => {
        console.log(`powershell -Command "${ps}"`);
        if (error) {
          console.log("❌ Lỗi xóa Task:", error.message);
          return;
        }
        console.log("✅ Xóa Task thành công.");
      });
      return;
    }
  });

  const taskName = "ITTeamTrackingToolOnWinLogon";
  
  exec(`schtasks /Query /TN "${taskName}"`, (err) => {
    if (!err) {
      console.log("✅ Task đã tồn tại.");
      return;
    }
    const exePath = process.execPath; // ví dụ: C:\Program Files\MyApp\app.exe
    
    // CMD command để tạo task
    const taskCmd = `schtasks /Create /TN "${taskName}" /TR "cmd.exe /c start \\"\\" \\"${exePath}\\"" /SC ONLOGON /RL HIGHEST /F`;

    const folder = app.getPath("userData");
    const cmdFile = path.join(folder, "create_task.cmd");
    // Tạo file .cmd tạm
    writeFileSync(cmdFile, taskCmd);

    // Chạy file .cmd với quyền admin
    const ps = `Start-Process -FilePath "${cmdFile}" -Verb RunAs`;

    console.log("Running:", ps);
    exec(`powershell -Command "${ps}"`, (error, stdout, stderr) => {
    if (error) {
      console.error("❌ Lỗi tạo Task:", error.message);
      console.error(stderr);
      return;
    }
    console.log(stdout);
    console.log("🎉 Tạo task thành công!");
  });
  });
  
}

const createWindow = () => {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize
  
  const winWidth = 500
  const winHeight = 750

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: screenWidth - winWidth,   // right edge
    y: screenHeight - winHeight, // bottom edge
    // Set the path of an additional "preload" script that can be used to
    // communicate between node-land and browser-land.

    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
    show: false,
    frame: false,

  });
  mainWindow.setIcon(path.join(__dirname, 'logo192.png'));
  // In production, set the initial browser path to the local bundle generated
  // by the Create React App build process.
  // In development, set it to localhost to allow live/hot-reloading.
  if (!app.isPackaged) {
    mainWindow.loadURL("http://localhost:3000");
    mainWindow.webContents.openDevTools();
  } else {
    const indexPath = `file://${path.join(process.resourcesPath, "app.asar", "build", "index.html")}`;
    mainWindow.loadURL(indexPath);
  }
  mainWindow.setMenu(null)

  // Check updates once the app is ready
  autoUpdater.checkForUpdatesAndNotify();

  mainWindow.on('close', event => {
      event.preventDefault()
      mainWindow.hide()
  })

  mainWindow.on('blur', () => {
    if (isForcedToShow) return;
    setTimeout(() => {
      if (!mainWindow.isFocused()) mainWindow.hide();
    }, 200);
  });

  // Tray menu
  const tray = new Tray(path.join(__dirname, 'logo.ico'));
  tray.on('double-click', (e) => {
      mainWindow.show();
  });

  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: 'Show App', click: () => {
        mainWindow.show();
      }
    },
    {
      label: 'Quit', click: () => {
        app.quit();
      }
    }
  ]));

  ipcMain.handle('information-computer', async (event, args) => {
    const networkInterfaces = await si.networkInterfaces();
    let localIp = null;
    networkInterfaces.forEach(element => {
      if (element.default) {
        localIp = element.ip4;
      }
    });
   
    return {
      localIp : localIp,
    }; 
  });

  ipcMain.handle('confirm-password-result', async (event, { confirmed, password }) => {
    if (confirmed) {
      console.log('Người dùng đồng ý, đang đặt mật khẩu...');
      return await setSystemPassword(password); 
    } else {
      console.log('Người dùng đã từ chối.');
      return false;
    }
  });

  ipcMain.handle("get-config", () => {
    if (isQuittingForUpdate) return;
    return readConfig();
  });

  ipcMain.handle("set-config", (e, newData) => {
    if (isQuittingForUpdate) return;
    return writeConfig(newData);
  });

  ipcMain.handle('check-update', async () => {
    if (!app.isPackaged) {
      return { status: 'dev', message: 'Đang ở môi trường Development, không update.' };
    }
    try {
      const result = await autoUpdater.checkForUpdates();
      return { status: 'checking', result };
    } catch (error) {
      return { status: 'error', message: error.message };
    }
  });

  checkForUpdatesSilent();
  // Automatically open Chrome's DevTools in development mode.
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }
}

// Load background REST server
require("./background");

const checkForUpdatesSilent = () => {
  // Không hiển thị log hay popup
  autoUpdater.autoDownload = true;       // tải ngầm
  autoUpdater.autoInstallOnAppQuit = true; // cài khi app đóng

  autoUpdater.checkForUpdates();

  autoUpdater.on("update-available", (info) => {
    if (mainWindow) {
      mainWindow.webContents.send('update-status', { status: 'available', info });
    }
  });

  autoUpdater.on("update-not-available", () => {
    if (mainWindow) {
      mainWindow.webContents.send('update-status', { status: 'latest' });
    }
  });

  autoUpdater.on("update-downloaded", async (info) => {
    if (mainWindow) {
      mainWindow.webContents.send('update-status', { status: 'downloaded', info });
    }
    setTimeout(() => {
      isQuittingForUpdate = true;
      autoUpdater.quitAndInstall(true, true);
    }, 3000);
  });

  autoUpdater.on("error", (err) => {
    console.error("❌ Lỗi auto update:", err == null ? "unknown" : err.message);
  });
}

// Setup a local proxy to adjust the paths of requested files when loading
// them from the local production bundle (e.g.: local fonts, etc...).
const setupLocalFilesNormalizerProxy = () => {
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

const updateDeviceOnlineStatus = async () => {
  const config = readConfig();
  if (!config?.device) return;

  try {
    const url = `${config.server}/api-public/device/heartbeat/${config.device}`;
    await axios.post(url, { online: true });
    console.log('Update status device online success !!');
  } catch (error) {
    console.error('Update status device online fail !!', error.message);
  }
};

const fetchDevicePasswordConfig = async () => {
  const config = readConfig();
  if (!config?.server) return;

  try {
    const isNoPassword = isPasswordNotSet();

    await axios.post(`${config.server}/api-public/device/has-password/${config.device}`, {
      hasPassword: !isNoPassword
    });
    
    const response = await axios.get(`${config.server}/api-public/setting/readBySettingKey/password_device`);
    
    // Kiểm tra nếu CHƯA có mật khẩu và server trả về thành công
    if (response.data.success && !isNoPassword) {
      if (mainWindow) {
        isForcedToShow = true;
        // Gửi mật khẩu mới xuống để React hiển thị
        mainWindow.webContents.send('trigger-password-modal', response.data.result.settingValue);
      }
    }
  } catch (error) {
    console.error('Fetch password config fail !!', error.message);
  }
};

const syncDeviceData = () => {
  updateDeviceOnlineStatus();
  setInterval(() => {
    // Chỉ kiểm tra khi cửa sổ đang ẩn để tránh làm phiền người dùng nếu họ đang dùng app
    if (!mainWindow.isVisible()) {
      fetchDevicePasswordConfig();
    }
  // }, 30 * 60 * 1000); // 30 phút
  }, 1 * 60 * 1000);
};

// This method will be called when Electron has finished its initialization and
// is ready to create the browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  if (isQuittingForUpdate) return;
  setupLocalFilesNormalizerProxy();
  createWindow();
  createTaskScheduler();
  // monitorUserActivity();
  syncDeviceData();
  ipcMain.on('open-external-link', (event, url) => {
    // Open the URL in the default web browser
    shell.openExternal(url);
  });

  app.on("activate",  () => {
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
app.on("window-all-closed", (e) => {
  e.preventDefault(); // ❗ không cho app tắt
});
 
app.on('before-quit', () => {
  if (isQuittingForUpdate) return;
  const config = readConfig();
  if(config?.device){
    const url = `${config?.server}/api-public/device/heartbeat/${config.device}`
    axios.post(url, { online: false }).then((response) => {
     console.log('Update status device offline success !!');
    }).catch((error) => {
     console.error('Update status device offline fall !!');
    });
  }
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.