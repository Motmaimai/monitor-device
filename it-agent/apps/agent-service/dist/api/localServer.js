"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLocalServer = createLocalServer;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const systeminformation_1 = __importDefault(require("systeminformation"));
// @ts-ignore
const get_installed_apps_1 = require("get-installed-apps");
const agentConfig_1 = require("../config/agentConfig");
const systemHelper_1 = require("../utils/systemHelper");
const licenseService_1 = require("../services/licenseService");
const systemService_1 = require("../services/systemService");
const cmdExecutor_1 = require("../utils/cmdExecutor");
const remoteService_1 = require("../services/remoteService");
const apiHelper_1 = require("../utils/apiHelper");
function createLocalServer() {
    const app = (0, express_1.default)();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    app.get('/ping', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        return res.status(200).json({
            success: true,
            message: 'Hello from your REST API!',
        });
    }));
    app.get('/config', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const data = (0, agentConfig_1.readConfig)();
        if (!data) {
            return res.status(404).json({ success: false, message: "Config not found" });
        }
        return res.status(200).json({ success: true, result: data });
    }));
    app.post('/information', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const info = { ...(0, agentConfig_1.readConfig)(), ...req.body };
        (0, agentConfig_1.writeConfig)(info);
        const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
        const apps = await (0, get_installed_apps_1.getInstalledApps)();
        const office = await (0, systemHelper_1.getOfficeProducts)();
        const devicePayload = {
            ...system,
            program: apps,
            info,
            office,
            windowsKey: (0, licenseService_1.cleanSlmgrJson)((0, licenseService_1.getSlmgrInfo)())
        };
        const response = await (0, apiHelper_1.apiPost)('api-public/device/create', devicePayload);
        if (!response.data.success)
            throw new Error();
        (0, agentConfig_1.writeConfig)({ device: response.data.result._id });
        return res.status(200).json({ success: true, message: "Update informaiton success !!" });
    }));
    app.get('/factory', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const { data } = await (0, apiHelper_1.apiGet)('api-public/factory/listAll');
        return res.status(200).json({
            success: true,
            result: data.result
        });
    }));
    app.get('/part', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const { data } = await (0, apiHelper_1.apiGet)('api-public/part/listAll');
        return res.status(200).json({
            success: true,
            result: data.result
        });
    }));
    app.post('/system', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const obj = req.body;
        const system = await systeminformation_1.default.get(obj);
        return res.status(200).json({
            success: true,
            result: system,
            message: 'Get system information success'
        });
    }));
    app.get('/systeminformation', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
        return res.status(200).json({
            success: true,
            result: system,
            message: 'Get system information success'
        });
    }));
    app.get('/installed-apps', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const apps = await (0, get_installed_apps_1.getInstalledApps)();
        return res.status(200).json({
            success: true,
            result: apps,
            message: 'Get installed apps success'
        });
    }));
    app.get('/tracking', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        const config = (0, agentConfig_1.readConfig)();
        const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
        const apps = await (0, get_installed_apps_1.getInstalledApps)();
        const office = await (0, systemHelper_1.getOfficeProducts)();
        const slmgrInfo = (0, licenseService_1.getSlmgrInfo)();
        return res.status(200).json({
            success: true,
            result: {
                ...system,
                program: apps,
                info: config,
                office,
                windowsKey: (0, licenseService_1.cleanSlmgrJson)(slmgrInfo)
            },
            message: 'Get tracking information success'
        });
    }));
    /* ======================== HOOKS ======================== */
    app.post('/hook/violation', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const { message } = req.body;
        if (!message) {
            return res.status(400).json({
                success: false,
                result: null,
                message: 'Message is required',
                error: 'Invalid request body'
            });
        }
        (0, apiHelper_1.showWinNotification)(message);
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/block-setting', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.lockSetting)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa truy cập cài đặt thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/unblock-setting', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.unlockSetting)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa truy cập cài đặt thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/block-usbstor', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.lockUSB)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa cổng USB thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/unblock-usbstor', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.unlockUSB)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa cổng USB thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/block-install', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        await (0, systemService_1.enableInstallBlock)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa cài đặt ứng dụng thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/unblock-install', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        await (0, systemService_1.disableInstallBlock)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa cài đặt ứng dụng thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/block-task-manager', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        await (0, systemService_1.startBlockTaskManager)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa taskmanager thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/unblock-task-manager', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        await (0, systemService_1.stopBlockTaskManager)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa taskmanager thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Hooking action success !'
        });
    }));
    app.post('/hook/lock-screen', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        await (0, systemService_1.lockScreen)();
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Screen locked successfully!'
        });
    }));
    app.post('/hook/block-network', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.lockNetwork)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa mạng thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Network blocked successfully!'
        });
    }));
    app.post('/hook/unblock-network', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.unlockNetwork)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa mạng thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Network unblocked successfully!'
        });
    }));
    app.post('/hook/block-bluetooth', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.lockBluetooth)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa bluetooth thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Bluetooth blocked successfully!'
        });
    }));
    app.post('/hook/unblock-bluetooth', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, systemService_1.unlockBluetooth)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa bluetooth thành công');
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Bluetooth unblocked successfully!'
        });
    }));
    app.post('/hook/exec-cmd', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const { cmd, cwd, timeout } = req.body;
        if (!cmd) {
            return res.status(400).json({
                success: false,
                result: null,
                message: "cmd is required",
                error: "Validation failed"
            });
        }
        const result = await (0, cmdExecutor_1.executeCmd)({ cmd, cwd, timeout });
        return res.status(200).json({
            success: true,
            result: result,
            message: 'Command executed successfully'
        });
    }));
    app.post('/hook/start-remote', (0, apiHelper_1.asyncHandler)(async (req, res) => {
        const config = (0, agentConfig_1.readConfig)();
        const deviceId = config?.device;
        const serverHost = config?.server || 'http://localhost:5000';
        if (!deviceId) {
            return res.status(400).json({ success: false, message: 'Device ID not found in config' });
        }
        const wsProtocol = serverHost.startsWith('https') ? 'wss:' : 'ws:';
        const cleanHost = serverHost.replace(/^https?:\/\//, '');
        const serverUrl = `${wsProtocol}//${cleanHost}?deviceId=${deviceId}&type=agent`;
        (0, remoteService_1.startRemoteAgent)(serverUrl);
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Remote session started successfully!'
        });
    }));
    app.post('/hook/stop-remote', (0, apiHelper_1.asyncHandler)(async (_, res) => {
        (0, remoteService_1.stopRemoteAgent)();
        return res.status(200).json({
            success: true,
            result: null,
            message: 'Remote session stopped successfully!'
        });
    }));
    return app;
}
