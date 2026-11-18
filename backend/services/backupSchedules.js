const mongoose = require('mongoose');
const { DEFAULTS, parseMonthly, occurrence, ZONES } = require('../utils/backupSchedule');
const KEYS = [...Object.keys(DEFAULTS), 'tracking_device', 'backup_configuration'];
async function readSchedules() {
  const values = { ...DEFAULTS, tracking_device: '0 * * * *' };
  const docs = await mongoose
    .model('Setting')
    .find({ settingKey: { $in: KEYS } })
    .lean();
  for (const doc of docs) values[doc.settingKey] = doc.settingValue;
  const warnings = [];
  const managed = values.backup_configuration;
  if (managed) {
    try {
      if (!ZONES.includes(managed.timezone)) throw Error('Invalid timezone');
      for (const [kind, key] of [
        ['DeviceHistory', 'backup_device_history'],
        ['AuditLog', 'backup_audit_log'],
      ]) {
        const config = managed[kind];
        if (!config || !['day', 'hour', 'minute'].every((k) => Number.isInteger(config[k])))
          throw Error('Invalid monthly schedule');
        values[key] = parseMonthly(`${config.minute} ${config.hour} ${config.day} * *`).cron;
      }
      values.backup_timezone = managed.timezone;
    } catch {
      Object.assign(values, DEFAULTS);
      warnings.push('backup_configuration');
    }
  }
  let timezone = values.backup_timezone;
  if (!ZONES.includes(timezone)) {
    timezone = DEFAULTS.backup_timezone;
    warnings.push('backup_timezone');
  }
  const result = {
    timezone,
    trackingCron: values.tracking_device,
    warnings,
    schedulerEnabled:
      process.env.NODE_ENV === 'production' || !!require('../cron').jobs.backup_reconcile,
  };
  for (const [kind, key] of [
    ['DeviceHistory', 'backup_device_history'],
    ['AuditLog', 'backup_audit_log'],
  ]) {
    let schedule;
    try {
      schedule = parseMonthly(values[key]);
    } catch {
      schedule = parseMonthly(DEFAULTS[key]);
      warnings.push(key);
    }
    result[kind] = { ...schedule, nextRun: occurrence(schedule, timezone).toISOString() };
  }
  return result;
}
async function saveSchedules(body) {
  if (!body || !ZONES.includes(body.timezone)) {
    const e = new Error('Unsupported timezone');
    e.status = 400;
    throw e;
  }
  const entries = [{ settingKey: 'backup_timezone', settingValue: body.timezone }];
  for (const [kind, key] of [
    ['DeviceHistory', 'backup_device_history'],
    ['AuditLog', 'backup_audit_log'],
  ]) {
    const config = body[kind];
    if (!config || !['day', 'hour', 'minute'].every((k) => Number.isInteger(config[k]))) {
      const e = new Error('Invalid monthly schedule');
      e.status = 400;
      throw e;
    }
    const schedule = parseMonthly(`${config.minute} ${config.hour} ${config.day} * *`);
    entries.push({ settingKey: key, settingValue: schedule.cron });
  }
  // One document prevents mixed timezone/day settings during concurrent saves.
  const settingValue = { timezone: body.timezone };
  for (const kind of ['DeviceHistory', 'AuditLog'])
    settingValue[kind] = parseMonthly(
      entries.find(
        (e) =>
          e.settingKey === (kind === 'DeviceHistory' ? 'backup_device_history' : 'backup_audit_log')
      ).settingValue
    );
  await mongoose
    .model('Setting')
    .updateOne(
      { settingKey: 'backup_configuration' },
      { $set: { settingValue, settingCategory: 'app_settings', valueType: 'Object' } },
      { upsert: true, writeConcern: { w: 'majority' } }
    );
  await require('../cron').startBackupJobs();
  return readSchedules();
}
module.exports = { readSchedules, saveSchedules };
