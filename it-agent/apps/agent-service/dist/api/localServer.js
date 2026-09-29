"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createLocalServer = createLocalServer;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const agent_config_1 = require("../config/agent.config");
const systemService_1 = require("../services/systemService");
const cmdExecutor_1 = require("../utils/cmdExecutor");
const systemCollector_1 = require("../collectors/systemCollector");
const apiHelper_1 = require("../utils/apiHelper");
function createLocalServer() {
    const app = (0, express_1.default)();
    app.use((0, cors_1.default)());
    app.use(express_1.default.json());
    const asyncHandler = (fn) => (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch((err) => {
            console.error(`[API Error] ${req.url}:`, err.message);
            res.status(500).json({
                success: false,
                result: null,
                message: err.message || "Internal Server Error",
                error: err.toString()
            });
        });
    };
    app.get('/ping', asyncHandler(async (_req, res) => {
        return res.status(200).json({ success: true, message: 'Hello from IT Agent Service!' });
    }));
    app.get('/config', asyncHandler(async (_req, res) => {
        const data = (0, agent_config_1.readConfig)();
        if (!data)
            return res.status(404).json({ success: false, message: "Config not found" });
        return res.status(200).json({ success: true, result: data });
    }));
    app.post('/information', asyncHandler(async (req, res) => {
        const info = { ...(0, agent_config_1.readConfig)(), ...req.body };
        (0, agent_config_1.writeConfig)(info);
        const devicePayload = await (0, systemCollector_1.collectFullSystemInfo)();
        const response = await (0, apiHelper_1.apiPost)('api-public/device/create', devicePayload);
        if (!response.data.success)
            throw new Error('Failed to register device on server');
        (0, agent_config_1.writeConfig)({ device: response.data.result._id });
        return res.status(200).json({ success: true, message: "Update information success !!" });
    }));
    app.get('/tracking', asyncHandler(async (_req, res) => {
        const trackingData = await (0, systemCollector_1.collectFullSystemInfo)();
        return res.status(200).json({ success: true, result: trackingData, message: 'Get tracking information success' });
    }));
    // ======================== HOOKS ENDPOINTS ========================
    app.post('/hook/violation', asyncHandler(async (req, res) => {
        const { message } = req.body;
        if (!message)
            return res.status(400).json({ success: false, message: 'Message is required' });
        (0, apiHelper_1.showWinNotification)(message);
        return res.status(200).json({ success: true, message: 'Hooking action success !' });
    }));
    app.post('/hook/block-usbstor', asyncHandler(async (_req, res) => {
        (0, systemService_1.lockUSB)();
        (0, apiHelper_1.showWinNotification)('[Success] Khóa cổng USB thành công');
        return res.status(200).json({ success: true, message: 'USB blocked' });
    }));
    app.post('/hook/unblock-usbstor', asyncHandler(async (_req, res) => {
        (0, systemService_1.unlockUSB)();
        (0, apiHelper_1.showWinNotification)('[Success] Mở khóa cổng USB thành công');
        return res.status(200).json({ success: true, message: 'USB unblocked' });
    }));
    app.post('/hook/exec-cmd', asyncHandler(async (req, res) => {
        const { cmd, cwd, timeout } = req.body;
        if (!cmd)
            return res.status(400).json({ success: false, message: "cmd is required" });
        const result = await (0, cmdExecutor_1.executeCmd)({ cmd, cwd, timeout });
        return res.status(200).json({ success: true, result, message: 'Command executed' });
    }));
    return app;
}
