"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.notifyUser = exports.asyncHandler = exports.apiPost = exports.apiGet = exports.ValidationError = void 0;
const axios_1 = __importDefault(require("axios"));
const agentConfig_1 = require("../config/agentConfig");
const events_1 = require("../api/events");
const systemService_1 = require("../services/systemService");
const cmdExecutor_1 = require("./cmdExecutor");
const logger_1 = require("./logger");
// Inventory payloads (installed programs, services) can be large on slow links.
const BACKEND_TIMEOUT_MS = 60_000;
/** Request input failed validation → 400. */
class ValidationError extends Error {
}
exports.ValidationError = ValidationError;
const serverUrl = (url) => {
    const config = (0, agentConfig_1.readConfig)();
    if (!(0, agentConfig_1.isServerUrl)(config?.server))
        throw new Error('Server address is not configured');
    return `${config.server.replace(/\/+$/, '')}/${url}`;
};
const apiGet = async (url) => axios_1.default.get(serverUrl(url), { timeout: BACKEND_TIMEOUT_MS });
exports.apiGet = apiGet;
const apiPost = async (url, data) => axios_1.default.post(serverUrl(url), data, { timeout: BACKEND_TIMEOUT_MS, maxBodyLength: Infinity });
exports.apiPost = apiPost;
const statusFor = (err) => {
    if (err instanceof ValidationError || err instanceof cmdExecutor_1.CommandRejectedError)
        return 400;
    if (err instanceof systemService_1.NotSupportedError)
        return 501;
    if (axios_1.default.isAxiosError(err))
        return 502;
    return 500;
};
const asyncHandler = (fn) => {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch((err) => {
            const status = statusFor(err);
            const message = status === 502 ? `Server request failed: ${(0, logger_1.errorMessage)(err)}` : (0, logger_1.errorMessage)(err) || 'Internal Server Error';
            logger_1.log.error('api.request_failed', { path: req.path, status, error: message });
            if (res.headersSent)
                return;
            res.status(status).json({
                success: false,
                result: null,
                message,
                error: status === 501 ? 'NOT_SUPPORTED' : status === 400 ? 'VALIDATION_FAILED' : 'OPERATION_FAILED',
            });
        });
    };
};
exports.asyncHandler = asyncHandler;
/**
 * Shows a message to the logged-in user(s). The service runs in session 0 and cannot display
 * anything itself, so the desktop app in each session receives the event and shows it.
 * Returns the number of desktop sessions it reached.
 */
const notifyUser = (message, title = 'Cảnh báo phần mềm vi phạm') => (0, events_1.publish)({ type: 'notification', title, message });
exports.notifyUser = notifyUser;
