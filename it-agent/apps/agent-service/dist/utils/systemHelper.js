"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getWindowsLicense = exports.getOfficeProducts = exports.SYSTEM_OBJECT = void 0;
const child_process_1 = require("child_process");
const agentConfig_1 = require("../config/agentConfig");
exports.SYSTEM_OBJECT = {
    cpu: '*',
    cpuCache: '*',
    currentLoad: '*',
    mem: '*',
    memLayout: '*',
    graphics: 'controllers, displays',
    battery: '*',
    osInfo: '*',
    uuid: '*',
    versions: '*',
    diskLayout: '*',
    fsSize: '*',
    networkInterfaces: '*',
    networkStats: '*',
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
    usb: '*',
    time: '*'
};
const OFFICE_PATHS = [
    `"C:\\Program Files\\Microsoft Office\\Office16\\ospp.vbs"`,
    `"C:\\Program Files\\Microsoft Office\\Office15\\ospp.vbs"`,
    `"C:\\Program Files (x86)\\Microsoft Office\\Office16\\ospp.vbs"`
];
/**
 * Hàm chạy lệnh qua child_process với Promise và timeout
 */
const runCmd = (cmd, timeout = 7000) => new Promise(resolve => {
    (0, child_process_1.exec)(cmd, { timeout }, (err, stdout) => {
        resolve(err ? null : stdout);
    });
});
/**
 * Phân tích kết quả output từ ospp.vbs để lấy thông tin Office
 */
const parseOfficeInfo = (output) => {
    const products = [];
    const blocks = output.split(/---------------------------------------/g);
    blocks.forEach(block => {
        const name = block.match(/LICENSE NAME:\s*(.*)/i);
        const key = block.match(/Last 5 characters of installed product key:\s*([A-Z0-9]+)/i);
        if (name) {
            products.push({
                productName: name[1].trim(),
                last5Key: key ? key[1] : null
            });
        }
    });
    return products;
};
/**
 * Lấy danh sách sản phẩm Microsoft Office kèm Cache theo ngày (24h)
 */
const getOfficeProducts = async () => {
    const currentConfig = (0, agentConfig_1.readConfig)();
    if (!currentConfig)
        return [];
    if (Date.now() - (currentConfig.lastOfficeScan || 0) < 86400000)
        return currentConfig.officeCache || [];
    let result = [];
    for (const path of OFFICE_PATHS) {
        const out = await runCmd(`cscript //nologo ${path} /dstatus`);
        if (out)
            result.push(...parseOfficeInfo(out));
    }
    (0, agentConfig_1.writeConfig)({
        officeCache: result,
        lastOfficeScan: Date.now()
    });
    return result;
};
exports.getOfficeProducts = getOfficeProducts;
/**
 * Lấy thông tin bản quyền Windows thông qua slmgr.vbs
 */
const getWindowsLicense = async () => {
    try {
        const output = await runCmd(`cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv`, 7000);
        return output;
    }
    catch {
        return null;
    }
};
exports.getWindowsLicense = getWindowsLicense;
