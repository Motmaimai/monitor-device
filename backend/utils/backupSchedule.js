const ZONES = ['Asia/Bangkok', 'Asia/Ho_Chi_Minh', 'UTC'];
const DEFAULTS = {
  backup_device_history: '0 0 1 * *',
  backup_audit_log: '0 1 1 * *',
  backup_timezone: 'Asia/Bangkok',
};
const fail = (message) => {
  const error = new Error(message);
  error.status = 400;
  throw error;
};
function parseMonthly(expression) {
  if (typeof expression !== 'string') fail('A monthly schedule is required');
  const match = /^(\d{1,2}) (\d{1,2}) (\d{1,2}) \* \*$/.exec(expression.trim());
  if (!match) fail('Backup schedules must run once a month');
  const [minute, hour, day] = match.slice(1).map(Number);
  if (minute > 59 || hour > 23 || day < 1 || day > 28)
    fail('Choose day 1-28, hour 0-23 and minute 0-59');
  return { minute, hour, day, cron: `${minute} ${hour} ${day} * *` };
}
function offset(zone) {
  if (!ZONES.includes(zone)) fail('Unsupported backup timezone');
  return zone === 'UTC' ? 0 : 7 * 3600000;
}
function monthStart(now = new Date(), zone = DEFAULTS.backup_timezone) {
  const local = new Date(now.getTime() + offset(zone));
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - offset(zone));
}
function occurrence(schedule, zone, now = new Date(), next = true) {
  const local = new Date(now.getTime() + offset(zone));
  let time =
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      schedule.day,
      schedule.hour,
      schedule.minute
    ) - offset(zone);
  if (next && time <= now.getTime())
    time =
      Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth() + 1,
        schedule.day,
        schedule.hour,
        schedule.minute
      ) - offset(zone);
  return new Date(time);
}
function validateSettingEntries(req, entries) {
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail('Invalid setting entry');
    const { settingKey, settingValue } = entry;
    if (!Object.hasOwn(DEFAULTS, settingKey) && settingKey !== 'backup_configuration') continue;
    if (!['admin', 'staffAdmin'].includes(req.admin?.role)) {
      const e = new Error('Backup configuration requires administrator access');
      e.status = 403;
      throw e;
    }
    if (settingKey === 'backup_timezone') offset(settingValue);
    else if (settingKey !== 'backup_configuration') parseMonthly(settingValue);
    fail('Manage backup schedules through Backup & Restore to save one atomic configuration');
  }
}
module.exports = { ZONES, DEFAULTS, parseMonthly, monthStart, occurrence, validateSettingEntries };
