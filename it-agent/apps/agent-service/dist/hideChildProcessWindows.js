"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * hideChildProcessWindows.ts
 * ---------------------------------------------------------------
 * Patch TOÀN CỤC cho module 'child_process': ép windowsHide: true
 * vào MỌI lệnh exec/execFile/spawn/fork/execSync/execFileSync/spawnSync
 * được gọi trong suốt vòng đời process — kể cả các lệnh gọi từ bên
 * trong node_modules (systeminformation, get-installed-apps, ...).
 *
 * BẮT BUỘC: import/require file này là DÒNG ĐẦU TIÊN của entry point,
 * trước mọi import khác. Áp dụng cho CẢ HAI nơi nếu cả hai đều có thể
 * spawn tiến trình con:
 *   - agent-service/src/index.ts  (Windows background service)
 *   - Electron main process entry (nếu UI cũng gọi trực tiếp các hàm
 *     trong systemService.ts, vd. khi người dùng bấm nút trên giao diện)
 *
 * Trên non-Windows, windowsHide là no-op nên patch này an toàn,
 * không ảnh hưởng tới macOS/Linux.
 * ---------------------------------------------------------------
 */
const child_process_1 = __importDefault(require("child_process"));
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !Buffer.isBuffer(v);
/**
 * Chèn/ép windowsHide: true vào object "options" trong danh sách
 * tham số, mà không phá vỡ các chữ ký gọi khác nhau của child_process:
 *   exec(command[, options][, callback])
 *   execFile(file[, args][, options][, callback])
 *   spawn(command[, args][, options])
 *   execSync(command[, options])
 *   spawnSync(command[, args][, options])
 * Nếu caller đã tự set windowsHide (kể cả false), tôn trọng lựa chọn đó.
 */
function patchOptions(args) {
    const newArgs = [...args];
    // Tìm object "options" hợp lệ gần cuối nhất, bỏ qua callback nếu có
    let optionsIndex = -1;
    for (let i = newArgs.length - 1; i >= 0; i--) {
        if (typeof newArgs[i] === 'function')
            continue; // callback, bỏ qua
        if (isPlainObject(newArgs[i]))
            optionsIndex = i;
        break; // gặp phần tử không phải function đầu tiên -> dừng
    }
    if (optionsIndex !== -1) {
        const opts = newArgs[optionsIndex];
        if (opts.windowsHide === undefined) {
            newArgs[optionsIndex] = { ...opts, windowsHide: true };
        }
    }
    else {
        // Không có options sẵn -> chèn trước callback (nếu có), hoặc nối cuối
        const lastIsCallback = typeof newArgs[newArgs.length - 1] === 'function';
        const insertAt = lastIsCallback ? newArgs.length - 1 : newArgs.length;
        newArgs.splice(insertAt, 0, { windowsHide: true });
    }
    return newArgs;
}
function wrap(original) {
    const wrapped = function (...args) {
        return original.apply(this, patchOptions(args));
    };
    // Giữ lại util.promisify.custom nếu có (vd. child_process.exec),
    // để code dùng util.promisify(exec) vẫn hoạt động đúng như cũ.
    const promisifyCustom = original[Symbol.for('nodejs.util.promisify.custom')];
    if (promisifyCustom) {
        wrapped[Symbol.for('nodejs.util.promisify.custom')] = promisifyCustom;
    }
    return wrapped;
}
/**
 * Một số export của 'child_process' ở Node.js bản mới (vd. Node 22) là
 * accessor property chỉ có getter (lazy-load nội bộ), không có setter ->
 * gán trực tiếp cp[name] = ... sẽ throw "Cannot set property ... which
 * has only a getter". Dùng Object.defineProperty để ghi đè toàn bộ
 * descriptor (chuyển accessor -> data property) thì gán được bình thường.
 */
function patchExport(name) {
    const original = child_process_1.default[name];
    if (typeof original !== 'function')
        return;
    try {
        Object.defineProperty(child_process_1.default, name, {
            value: wrap(original),
            writable: true,
            enumerable: true,
            configurable: true,
        });
    }
    catch (err) {
        // Nếu property không configurable (hiếm gặp) thì bỏ qua, không crash app
        console.warn(`[hideChildProcessWindows] Không thể patch child_process.${name}:`, err?.message);
    }
}
['exec', 'execFile', 'spawn', 'fork'].forEach(patchExport);
['execSync', 'execFileSync', 'spawnSync'].forEach(patchExport);
