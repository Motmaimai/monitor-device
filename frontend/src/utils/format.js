/*
  Display formatting for monitoring data. Every formatter returns EMPTY for missing data so
  "not collected" is never confused with a real 0.
*/
export const EMPTY = '—';

const isMissing = (value) => value === null || value === undefined || value === '';

const toNumber = (value) => {
  if (isMissing(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** 1024-based sizes, as Windows reports them: 17179869184 → "16 GB". */
export function formatBytes(bytes, digits = 1) {
  const n = toNumber(bytes);
  if (n === null || n < 0) return EMPTY;
  if (n === 0) return '0 B';
  const exp = Math.min(Math.floor(Math.log(n) / Math.log(1024)), UNITS.length - 1);
  const value = n / 1024 ** exp;
  return `${value.toFixed(exp === 0 || Number.isInteger(value) ? 0 : digits)} ${UNITS[exp]}`;
}

export function formatPercent(value, digits = 0) {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  return `${n.toFixed(digits)}%`;
}

/** used / total as a 0–100 number, or null when total is unknown or zero. */
export function percentOf(used, total) {
  const u = toNumber(used);
  const t = toNumber(total);
  if (u === null || t === null || t <= 0) return null;
  return (u / t) * 100;
}

export function formatNumber(value) {
  const n = toNumber(value);
  if (n === null) return EMPTY;
  return n.toLocaleString();
}

const pad = (n) => String(n).padStart(2, '0');

/** dd/mm/yyyy hh:mm — the date order already used across the app. */
export function formatDateTime(value) {
  if (isMissing(value)) return EMPTY;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return EMPTY;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

/** "just now", "5 min ago", "3 h ago", "12 d ago". */
export function formatRelative(value, now = Date.now()) {
  if (isMissing(value)) return EMPTY;
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return EMPTY;
  const diff = Math.max(0, now - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Seconds → "3d 4h 12m". */
export function formatDuration(seconds) {
  const n = toNumber(seconds);
  if (n === null || n < 0) return EMPTY;
  const d = Math.floor(n / 86400);
  const h = Math.floor((n % 86400) / 3600);
  const m = Math.floor((n % 3600) / 60);
  return d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
}

export const orEmpty = (value) => (isMissing(value) ? EMPTY : value);

/** The interface flagged default by the agent, else the first non-internal one with an IPv4. */
export function primaryInterface(networkInterfaces) {
  if (!Array.isArray(networkInterfaces)) return null;
  return (
    networkInterfaces.find((n) => n?.default) ||
    networkInterfaces.find((n) => !n?.internal && n?.ip4) ||
    null
  );
}

export const sumBy = (list, key) =>
  Array.isArray(list) ? list.reduce((acc, item) => acc + (toNumber(item?.[key]) || 0), 0) : null;
