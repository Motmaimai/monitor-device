"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.collectFullSystemInfo = collectFullSystemInfo;
const systeminformation_1 = __importDefault(require("systeminformation"));
// @ts-ignore
const get_installed_apps_1 = require("get-installed-apps");
const systemHelper_1 = require("../utils/systemHelper");
const licenseService_1 = require("../services/licenseService");
const agent_config_1 = require("../config/agent.config");
async function collectFullSystemInfo() {
    const config = (0, agent_config_1.readConfig)();
    const system = await systeminformation_1.default.get(systemHelper_1.SYSTEM_OBJECT);
    const apps = await (0, get_installed_apps_1.getInstalledApps)();
    const office = await (0, systemHelper_1.getOfficeProducts)();
    const slmgrInfo = (0, licenseService_1.getSlmgrInfo)();
    return {
        ...system,
        program: apps,
        info: config,
        office,
        windowsKey: (0, licenseService_1.cleanSlmgrJson)(slmgrInfo)
    };
}
