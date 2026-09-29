import express from 'express';
import cors from 'cors';
import si from 'systeminformation';
// @ts-ignore
import { getInstalledApps } from 'get-installed-apps';
import { readConfig, writeConfig } from '../config/agentConfig';
import { SYSTEM_OBJECT, getOfficeProducts } from '../utils/systemHelper';
import { getSlmgrInfo, cleanSlmgrJson } from '../services/licenseService';
import { 
  lockSetting, unlockSetting, lockUSB, unlockUSB, 
  enableInstallBlock, disableInstallBlock, 
  startBlockTaskManager, stopBlockTaskManager, 
  lockScreen, lockNetwork, unlockNetwork, 
  lockBluetooth, unlockBluetooth 
} from '../services/systemService';
import { executeCmd } from '../utils/cmdExecutor';
import { startRemoteAgent, stopRemoteAgent } from '../services/remoteService';
import { apiGet, apiPost, asyncHandler, showWinNotification } from '../utils/apiHelper';

export function createLocalServer() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  
  app.get('/ping',asyncHandler (async (_, res) => {
    return res.status(200).json({
      success: true,
      message: 'Hello from your REST API!',
    });
  }));

  app.get('/config',asyncHandler (async (_, res) => {
    const data = readConfig();
    
    if (!data) {
      return res.status(404).json({ success: false, message: "Config not found" });
    }

    return res.status(200).json({ success: true, result: data });
  }));

  app.post('/information', asyncHandler (async (req, res) => {
    const info = { ...readConfig(), ...req.body };
    writeConfig(info);

    const system = await si.get(SYSTEM_OBJECT);
    const apps = await getInstalledApps();
    const office = await getOfficeProducts();

    const devicePayload = {
      ...system,
      program: apps,
      info,
      office,
      windowsKey: cleanSlmgrJson(getSlmgrInfo())
    };

    const response = await apiPost('api-public/device/create', devicePayload);
    if (!response.data.success) throw new Error();

    writeConfig({ device: response.data.result._id });

    return res.status(200).json({ success: true, message: "Update informaiton success !!" });
  }));

  app.get('/factory', asyncHandler (async (_, res) => {
    const { data } = await apiGet('api-public/factory/listAll');
    
    return res.status(200).json({ 
      success: true, 
      result: data.result 
    });
  }));

  app.get('/part', asyncHandler (async (_, res) => {
    const { data } = await apiGet('api-public/part/listAll');
    
    return res.status(200).json({ 
      success: true, 
      result: data.result 
    });
  }));

  app.post('/system', asyncHandler (async (req, res) => {
    const obj = req.body;
    const system = await si.get(obj);
    
    return res.status(200).json({
      success: true,
      result: system,
      message: 'Get system information success'
    });
  }));

  app.get('/systeminformation', asyncHandler (async  (_, res) => {
    const system = await si.get(SYSTEM_OBJECT);
    
    return res.status(200).json({
      success: true,
      result: system,
      message: 'Get system information success'
    });
  }));

  app.get('/installed-apps', asyncHandler (async (_, res) => {
    const apps = await getInstalledApps();
    
    return res.status(200).json({
      success: true,
      result: apps,
      message: 'Get installed apps success'
    });
  }));

  app.get('/tracking', asyncHandler(async (_, res) => {
      const config = readConfig();
      const system = await si.get(SYSTEM_OBJECT);
      const apps = await getInstalledApps();
      const office = await getOfficeProducts();
      const slmgrInfo = getSlmgrInfo();

      return res.status(200).json({
        success: true,
        result: {
          ...system,
          program: apps,
          info: config,
          office,
          windowsKey: cleanSlmgrJson(slmgrInfo)
        },
        message: 'Get tracking information success'
      })
    }) 
  );
  /* ======================== HOOKS ======================== */

  app.post('/hook/violation', asyncHandler(async (req, res) => {
    const { message } = req.body;
    if (!message) {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Message is required',
        error: 'Invalid request body'
      });
    }

    showWinNotification(message);

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/block-setting', asyncHandler(async (_, res) => {
    lockSetting();
    showWinNotification('[Success] Khóa truy cập cài đặt thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/unblock-setting',asyncHandler(async (_, res) => {
    unlockSetting();
    showWinNotification('[Success] Mở khóa truy cập cài đặt thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/block-usbstor',asyncHandler(async (_, res) => {
    lockUSB();
    showWinNotification('[Success] Khóa cổng USB thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/unblock-usbstor',asyncHandler(async (_, res) => {
    unlockUSB();
    showWinNotification('[Success] Mở khóa cổng USB thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/block-install',asyncHandler(async (_, res) => {
    await enableInstallBlock();
    showWinNotification('[Success] Khóa cài đặt ứng dụng thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/unblock-install',asyncHandler(async (_, res) => {
    await disableInstallBlock();
    showWinNotification('[Success] Mở khóa cài đặt ứng dụng thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/block-task-manager',asyncHandler(async (_, res) => {
    await startBlockTaskManager();
    showWinNotification('[Success] Khóa taskmanager thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/unblock-task-manager',asyncHandler(async  (_, res) => {
    await stopBlockTaskManager();
    showWinNotification('[Success] Mở khóa taskmanager thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Hooking action success !'
    });
  }));

  app.post('/hook/lock-screen', asyncHandler(async (_, res) => {
    await lockScreen();
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Screen locked successfully!'
    });
  }));

  app.post('/hook/block-network', asyncHandler(async (_, res) => {
    lockNetwork();
    showWinNotification('[Success] Khóa mạng thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Network blocked successfully!'
    });
  }));

  app.post('/hook/unblock-network', asyncHandler(async (_, res) => {
    unlockNetwork();
    showWinNotification('[Success] Mở khóa mạng thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Network unblocked successfully!'
    });
  }));

  app.post('/hook/block-bluetooth', asyncHandler(async (_, res) => {
    lockBluetooth();
    showWinNotification('[Success] Khóa bluetooth thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Bluetooth blocked successfully!'
    });
  }));

  app.post('/hook/unblock-bluetooth', asyncHandler(async (_, res) => {
    unlockBluetooth();
    showWinNotification('[Success] Mở khóa bluetooth thành công');
    return res.status(200).json({
      success: true,
      result: null,
      message: 'Bluetooth unblocked successfully!'
    });
  }));

  app.post('/hook/exec-cmd', asyncHandler(async (req, res) => {
    const { cmd, cwd, timeout } = req.body;

    if (!cmd) {
      return res.status(400).json({
        success: false,
        result: null,
        message: "cmd is required",
        error: "Validation failed"
      });
    }

    const result = await executeCmd({ cmd, cwd, timeout });

    return res.status(200).json({
      success: true,
      result: result,
      message: 'Command executed successfully'
    });
  }));

  app.post('/hook/start-remote', asyncHandler(async (req, res) => {
    const config = readConfig();
    const deviceId = config?.device;
    const serverHost = config?.server || 'http://localhost:5000';

    if (!deviceId) {
      return res.status(400).json({ success: false, message: 'Device ID not found in config' });
    }

    const wsProtocol = serverHost.startsWith('https') ? 'wss:' : 'ws:';
    const cleanHost = serverHost.replace(/^https?:\/\//, '');
    const serverUrl = `${wsProtocol}//${cleanHost}?deviceId=${deviceId}&type=agent`;

    startRemoteAgent(serverUrl);

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Remote session started successfully!'
    });
  }));

  app.post('/hook/stop-remote', asyncHandler(async (_, res) => {
    stopRemoteAgent();

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Remote session stopped successfully!'
    });
  }));
  return app;
}