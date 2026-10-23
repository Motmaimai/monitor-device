/*
  Single definition of "online" for every device report and filter.

  The agent heartbeat sets isOnline/lastSeen, and the cron job (check_device_online) flips
  isOnline to false once lastSeen is older than ONLINE_WINDOW_MS. Between two cron runs the flag
  can still say true for a device that stopped reporting, so reports must check both.
*/

const ONLINE_WINDOW_MS = 10 * 60 * 1000; // 10 phút

// CPU or RAM at or above this share of capacity flags an online device as "high usage"
// (value used by the dashboard alert since it was introduced).
const USAGE_ALERT_PERCENT = 60;

const onlineThreshold = (now = Date.now()) => new Date(now - ONLINE_WINDOW_MS);

// Mongo filter for devices that count as online right now.
const onlineFilter = (now = Date.now()) => ({
  isOnline: true,
  lastSeen: { $gte: onlineThreshold(now) },
});

// Complement of onlineFilter (also covers isOnline null/missing and lastSeen missing).
const offlineFilter = (now = Date.now()) => ({
  $or: [{ isOnline: { $ne: true } }, { lastSeen: { $not: { $gte: onlineThreshold(now) } } }],
});

// Same rule as an aggregation expression, for $cond / $facet stages.
const onlineExpr = (now = Date.now()) => ({
  $and: [{ $eq: ['$isOnline', true] }, { $gte: ['$lastSeen', onlineThreshold(now)] }],
});

module.exports = {
  ONLINE_WINDOW_MS,
  USAGE_ALERT_PERCENT,
  onlineThreshold,
  onlineFilter,
  offlineFilter,
  onlineExpr,
};
