import dns from 'dns';
import net from 'net';
import { Request, Response, NextFunction, RequestHandler } from 'express';
import { readConfig, isServerUrl } from '../config/agentConfig';
import { log } from '../utils/logger';

/**
 * Who may call a route of the local API (it listens on all interfaces because the backend
 * reaches the agent at the device's LAN address).
 *
 *  local   – loopback only: the desktop app on this machine.
 *  backend – the backend server (addresses of config.server's host, plus hookAllowedSources).
 *            Not loopback, so a local unprivileged process cannot reach the privileged hooks,
 *            unless the backend itself runs on this machine.
 *  any     – unauthenticated health check.
 *
 * Requests made by a web browser are refused outright: browsers attach Origin / Sec-Fetch-*
 * headers (the desktop and backend use plain Node HTTP clients, which do not), so a web page the
 * user visits cannot drive the agent through CSRF or DNS rebinding.
 */
export type RoutePolicy = 'local' | 'backend' | 'any';

const DNS_CACHE_MS = 5 * 60 * 1000;
let dnsCache: { host: string; addresses: string[]; at: number } | null = null;

export const normalizeAddress = (address: string | undefined): string =>
  (address || '').replace(/^::ffff:/i, '').toLowerCase();

export const isLoopback = (address: string): boolean =>
  address === '::1' || /^127\./.test(address);

const ipv4ToInt = (ip: string): number =>
  ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;

/** "10.0.0.5", "10.0.0.0/8", "::1" → does `address` match? */
export function matchesSource(address: string, rule: string): boolean {
  const [base, bitsText] = rule.trim().toLowerCase().split('/');
  if (!bitsText) return normalizeAddress(base) === address;
  if (!net.isIPv4(base) || !net.isIPv4(address)) return false;
  const bits = Number(bitsText);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(base) & mask) === (ipv4ToInt(address) & mask);
}

async function backendAddresses(): Promise<string[]> {
  const config = readConfig() || {};
  const rules = Array.isArray(config.hookAllowedSources)
    ? config.hookAllowedSources.filter((r: unknown): r is string => typeof r === 'string')
    : [];
  if (!isServerUrl(config.server)) return rules;

  const host = new URL(config.server).hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return [...rules, normalizeAddress(host)];

  if (!dnsCache || dnsCache.host !== host || Date.now() - dnsCache.at > DNS_CACHE_MS) {
    try {
      const resolved = await dns.promises.lookup(host, { all: true });
      dnsCache = { host, addresses: resolved.map((r) => normalizeAddress(r.address)), at: Date.now() };
    } catch {
      dnsCache = { host, addresses: [], at: Date.now() };
    }
  }
  return [...rules, ...dnsCache.addresses];
}

export async function isBackendSource(address: string): Promise<boolean> {
  const rules = await backendAddresses();
  return rules.some((rule) => matchesSource(address, rule));
}

const deny = (res: Response, status: number, message: string) =>
  res.status(status).json({ success: false, result: null, message, error: 'ACCESS_DENIED' });

/** Global: refuse browser-originated requests (see module comment). */
export const rejectBrowserRequests: RequestHandler = (req, res, next) => {
  if (req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined) {
    log.warn('access.browser_request_rejected', {
      source: normalizeAddress(req.socket.remoteAddress),
      path: req.path,
      origin: String(req.headers.origin || ''),
    });
    deny(res, 403, 'Browser requests are not accepted');
    return;
  }
  next();
};

export const allow =
  (policy: RoutePolicy): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    if (policy === 'any') return next();
    const source = normalizeAddress(req.socket.remoteAddress);

    if (policy === 'local') {
      if (isLoopback(source)) return next();
      log.warn('access.denied', { policy, source, path: req.path });
      return deny(res, 403, 'This endpoint is only available on this computer');
    }

    isBackendSource(source)
      .then((ok) => {
        if (ok) return next();
        log.warn('access.denied', { policy, source, path: req.path });
        deny(res, 403, `Caller ${source} is not the configured server`);
      })
      .catch(next);
  };
