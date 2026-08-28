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
const { writeFileSync, existsSync, unlinkSync } = require("fs");
const axios = require('axios');
const { sendChatFromUser } = require("./services/remoteService");
const { initStates } = require("./services/systemService");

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

const removeOldTaskScheduler = () => {
  const taskName = "ITTeamTrackingToolOnWinLogon";
  
  // Kiểm tra xem task cũ còn tồn tại không
  exec(`schtasks /Query /TN "${taskName}"`, (err) => {
    if (err) {
      console.log("✅ Task Scheduler cũ không tồn tại hoặc đã được dọn dẹp.");
      return;
    }

    console.log("🧹 Phát hiện Task Scheduler cũ, đang tiến hành xóa...");
    const taskCmd = `schtasks /Delete /TN "${taskName}" /F`;

    const folder = app.getPath("userData");
    const cmdFile = path.join(folder, "remove_task.cmd");
    
    try {
      writeFileSync(cmdFile, taskCmd);
      const ps = `Start-Process -FilePath "${cmdFile}" -Verb RunAs -Wait`;

      exec(`powershell -Command "${ps}"`, (error, stdout, stderr) => {
        if (existsSync(cmdFile)) unlinkSync(cmdFile);

        if (error) {
          console.error("❌ Không thể xóa Task Scheduler cũ:", error.message);
          return;
        }
        console.log("🎉 Đã dọn dẹp Task Scheduler cũ thành công!");
      });
    } catch (e) {
      console.error("❌ Lỗi khi dọn dẹp task cũ:", e.message);
    }
  });
};

const createAllUsersAutoStart = () => {
  const appName = "ITTeamTrackingTool";
  const exePath = process.execPath; 

  try {
    // 1. Kiểm tra xem Registry key đã tồn tại chưa (Đọc HKLM không cần quyền Admin, không bật cửa sổ)
    const queryCmd = `reg query "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" /v "${appName}"`;
    const output = execSync(queryCmd, { encoding: 'utf8' });

    // Nếu đã tồn tại và trỏ đúng đường dẫn file chạy hiện tại thì bỏ qua luôn, không làm phiền người dùng
    if (output.includes(exePath)) {
      console.log("✅ Auto-start cho tất cả tài khoản đã được thiết lập sẵn.");
      return;
    }
  } catch (e) {
    // Nếu chưa có, lệnh reg query sẽ văng lỗi (catch), ta sẽ tiến hành tạo mới ở dưới
  }

  // 2. Nếu chưa có hoặc path bị thay đổi, tiến hành tạo file cmd xin quyền Admin để ghi Registry
  const regCmd = `reg add "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run" /v "${appName}" /t REG_SZ /d "\\"${exePath}\\"" /f`;

  const folder = app.getPath("userData");
  const cmdFile = path.join(folder, "create_task.cmd");
  
  try {
    writeFileSync(cmdFile, regCmd);

    // Chỉ hiện UAC đúng 1 lần duy nhất khi máy chưa có hoặc chưa khớp cấu hình
    const ps = `Start-Process -FilePath "${cmdFile}" -Verb RunAs -Wait`;

    console.log("Đang cấu hình tự động khởi động cho tất cả tài khoản...");
    exec(`powershell -Command "${ps}"`, (error, stdout, stderr) => {
      // Dọn dẹp file cmd tạm
      if (existsSync(cmdFile)) {
        unlinkSync(cmdFile);
      }

      if (error) {
        console.error("❌ Lỗi thiết lập (Người dùng có thể đã từ chối quyền Admin):", error.message);
        if (stderr) console.error(stderr);
        return;
      }
      
      console.log("🎉 Đã cấu hình ứng dụng chạy cho tất cả tài khoản thành công!");
    });
  } catch (e) {
    console.error("❌ Lỗi xử lý file hệ thống:", e.message);
  }
};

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

  ipcMain.handle('manual-sync-config', async () => {
    return await manualSyncConfig();
  });

  ipcMain.handle('restart-app', () => {
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle('hide-window', () => {
    if (mainWindow) {
      mainWindow.hide();
    }
  });

  ipcMain.on('send-chat-to-user', (event, text) => {
    sendChatFromUser(text);
  });

  checkForUpdatesSilent();
  
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }
}

require("./background");

const checkForUpdatesSilent = () => {
  autoUpdater.autoDownload = true;     
  autoUpdater.autoInstallOnAppQuit = true; 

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
    
    if (response.data.success && !isNoPassword) {
      if (mainWindow) {
        isForcedToShow = true;
        mainWindow.webContents.send('trigger-password-modal', response.data.result.settingValue);
      }
    }
  } catch (error) {
    console.error('Fetch password config fail !!', error.message);
  }
};

const manualSyncConfig = async () => {
  try {
    const interfaces = await si.networkInterfaces();
    const defaultIF = interfaces.find(i => i.default && i.mac);
    
    if (!defaultIF) {
      return { success: false, message: 'Không tìm thấy card mạng mặc định.' };
    }

    const currentConfig = readConfig() || {};

    const serverUrl = currentConfig.server || 'http://100.100.155.248:8000/'; 

    const response = await axios.get(`${serverUrl}/api-public/device/update-info-agent/${defaultIF.mac}`);

    const info = response?.data?.result?.info;
    
    if (!info) {
      return { success: false, message: 'Không tìm thấy thông tin agent trên server.' };
    }

    // Ghi lại vào file config.json
    writeConfig({
      ...currentConfig,
      username: info.username,
      factory: info.factory?._id,
      part: info.part?._id,
      updatedAt: new Date().toISOString()
    });

    return { success: true, message: 'Đồng bộ thông tin cấu hình thành công!' };
  } catch (error) {
    console.error('Manual sync config error:', error.message);
    return { success: false, message: error.message };
  }
};

const syncDeviceData = () => {
  updateDeviceOnlineStatus();
  setInterval(() => {
    if (!mainWindow.isVisible()) {
      fetchDevicePasswordConfig();
    }
  }, 30 * 60 * 1000); 
};

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
  app.whenReady().then(() => {
    if (isQuittingForUpdate) return;
    setupLocalFilesNormalizerProxy();
    createWindow();
    createAllUsersAutoStart();
    removeOldTaskScheduler();
    // monitorUserActivity();
    syncDeviceData();
    initStates();
    ipcMain.on('open-external-link', (event, url) => {
      shell.openExternal(url);
    });

    app.on("activate",  () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });
}

app.on("window-all-closed", (e) => {
  e.preventDefault();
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
