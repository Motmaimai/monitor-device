const { service } = require('./backupManager');
// Compatibility entry points: all archival and deletion now use the verified manager.
async function run(kind) {
  const config = await require('./backupSchedules').readSchedules();
  const job = await service().start(kind, { timezone: config.timezone });
  await job.completion;
  const saved = await service().load(job.record._id);
  if (!saved.record.verified || saved.record.status !== 'completed')
    throw Error('Backup did not complete');
  return { id: saved.record._id, count: saved.record.count, purged: saved.record.purged };
}
module.exports = {
  backupDeviceHistoryLastMonthLogs: () => run('DeviceHistory'),
  backupAuditLogLastMonthLogs: () => run('AuditLog'),
};
