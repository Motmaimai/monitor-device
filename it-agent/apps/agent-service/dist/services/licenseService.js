"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cleanSlmgrJson = exports.getSlmgrInfo = void 0;
const child_process_1 = require("child_process");
/**
 * Phân tích chuỗi output từ lệnh slmgr thành dạng Key-Value object
 */
const parseSlmgrOutput = (text) => {
    return text.split(/\r?\n/).reduce((acc, line) => {
        const match = line.match(/^([^:]+):\s*(.*)$/);
        if (match) {
            acc[match[1].trim()] = match[2].trim();
        }
        return acc;
    }, {});
};
/**
 * Thực thi lệnh lấy thông tin chi tiết bản quyền Windows qua slmgr.vbs
 */
const getSlmgrInfo = () => {
    try {
        const output = (0, child_process_1.execSync)('cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv', {
            encoding: 'utf8'
        });
        return parseSlmgrOutput(output);
    }
    catch {
        return null;
    }
};
exports.getSlmgrInfo = getSlmgrInfo;
/**
 * Chuẩn hóa và làm sạch dữ liệu slmgr để đưa vào payload gửi lên server
 */
const cleanSlmgrJson = (raw) => {
    if (!raw)
        return {};
    const map = {
        'Software licensing service version': 'serviceVersion',
        'Name': 'name',
        'Description': 'description',
        'Partial Product Key': 'keyLast5',
        'License Status': 'licenseStatus'
    };
    return Object.entries(raw).reduce((acc, [k, v]) => {
        const key = map[k] || k.toLowerCase().replace(/\W+/g, '_');
        acc[key] = v;
        return acc;
    }, {});
};
exports.cleanSlmgrJson = cleanSlmgrJson;
