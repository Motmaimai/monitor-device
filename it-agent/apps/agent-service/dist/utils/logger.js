"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorMessage = exports.log = void 0;
const write = (level, event, fields = {}) => {
    const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields });
    if (level === 'error')
        process.stderr.write(line + '\n');
    else
        process.stdout.write(line + '\n');
};
exports.log = {
    info: (event, fields) => write('info', event, fields),
    warn: (event, fields) => write('warn', event, fields),
    error: (event, fields) => write('error', event, fields),
};
const errorMessage = (err) => err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown error';
exports.errorMessage = errorMessage;
