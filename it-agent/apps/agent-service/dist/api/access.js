"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.allow = exports.rejectBrowserRequests = exports.isLoopback = exports.normalizeAddress = void 0;
exports.matchesSource = matchesSource;
exports.isBackendSource = isBackendSource;
const dns_1 = __importDefault(require("dns"));
const net_1 = __importDefault(require("net"));
const agentConfig_1 = require("../config/agentConfig");
const logger_1 = require("../utils/logger");
const DNS_CACHE_MS = 5 * 60 * 1000;
let dnsCache = null;
const normalizeAddress = (address) => (address || '').replace(/^::ffff:/i, '').toLowerCase();
exports.normalizeAddress = normalizeAddress;
const isLoopback = (address) => address === '::1' || /^127\./.test(address);
exports.isLoopback = isLoopback;
const ipv4ToInt = (ip) => ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
/** "10.0.0.5", "10.0.0.0/8", "::1" → does `address` match? */
function matchesSource(address, rule) {
    const [base, bitsText] = rule.trim().toLowerCase().split('/');
    if (!bitsText)
        return (0, exports.normalizeAddress)(base) === address;
    if (!net_1.default.isIPv4(base) || !net_1.default.isIPv4(address))
        return false;
    const bits = Number(bitsText);
    if (!Number.isInteger(bits) || bits < 0 || bits > 32)
        return false;
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (ipv4ToInt(base) & mask) === (ipv4ToInt(address) & mask);
}
async function backendAddresses() {
    const config = (0, agentConfig_1.readConfig)() || {};
    const rules = Array.isArray(config.hookAllowedSources)
        ? config.hookAllowedSources.filter((r) => typeof r === 'string')
        : [];
    if (!(0, agentConfig_1.isServerUrl)(config.server))
        return rules;
    const host = new URL(config.server).hostname.replace(/^\[|\]$/g, '');
    if (net_1.default.isIP(host))
        return [...rules, (0, exports.normalizeAddress)(host)];
    if (!dnsCache || dnsCache.host !== host || Date.now() - dnsCache.at > DNS_CACHE_MS) {
        try {
            const resolved = await dns_1.default.promises.lookup(host, { all: true });
            dnsCache = { host, addresses: resolved.map((r) => (0, exports.normalizeAddress)(r.address)), at: Date.now() };
        }
        catch {
            dnsCache = { host, addresses: [], at: Date.now() };
        }
    }
    return [...rules, ...dnsCache.addresses];
}
async function isBackendSource(address) {
    const rules = await backendAddresses();
    return rules.some((rule) => matchesSource(address, rule));
}
const deny = (res, status, message) => res.status(status).json({ success: false, result: null, message, error: 'ACCESS_DENIED' });
/** Global: refuse browser-originated requests (see module comment). */
const rejectBrowserRequests = (req, res, next) => {
    if (req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined) {
        logger_1.log.warn('access.browser_request_rejected', {
            source: (0, exports.normalizeAddress)(req.socket.remoteAddress),
            path: req.path,
            origin: String(req.headers.origin || ''),
        });
        deny(res, 403, 'Browser requests are not accepted');
        return;
    }
    next();
};
exports.rejectBrowserRequests = rejectBrowserRequests;
const allow = (policy) => (req, res, next) => {
    if (policy === 'any')
        return next();
    const source = (0, exports.normalizeAddress)(req.socket.remoteAddress);
    if (policy === 'local') {
        if ((0, exports.isLoopback)(source))
            return next();
        logger_1.log.warn('access.denied', { policy, source, path: req.path });
        return deny(res, 403, 'This endpoint is only available on this computer');
    }
    isBackendSource(source)
        .then((ok) => {
        if (ok)
            return next();
        logger_1.log.warn('access.denied', { policy, source, path: req.path });
        deny(res, 403, `Caller ${source} is not the configured server`);
    })
        .catch(next);
};
exports.allow = allow;
