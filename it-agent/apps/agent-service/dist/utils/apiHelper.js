"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.showWinNotification = exports.asyncHandler = exports.apiPost = exports.apiGet = void 0;
const axios_1 = __importDefault(require("axios"));
const node_notifier_1 = __importDefault(require("node-notifier"));
const path_1 = __importDefault(require("path"));
const agent_config_1 = require("../config/agent.config");
const apiGet = async (url) => {
    const config = (0, agent_config_1.readConfig)();
    return axios_1.default.get(`${config?.server}/${url}`);
};
exports.apiGet = apiGet;
const apiPost = async (url, data) => {
    const config = (0, agent_config_1.readConfig)();
    return axios_1.default.post(`${config?.server}/${url}`, data);
};
exports.apiPost = apiPost;
const asyncHandler = (fn) => {
    return (req, res, next) => {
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
};
exports.asyncHandler = asyncHandler;
const showWinNotification = (message) => {
    node_notifier_1.default.notify({
        title: 'Cảnh báo phần mềm vi phạm',
        message,
        icon: path_1.default.join(__dirname, '../logo192.png'), // Điều chỉnh lại đường dẫn icon nếu cần thiết tùy theo cấu trúc thư mục dist
        sound: true,
        timeout: 5
    });
};
exports.showWinNotification = showWinNotification;
