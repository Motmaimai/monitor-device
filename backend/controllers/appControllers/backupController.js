const { service, TYPES } = require('../../services/backupManager');
const { readSchedules, saveSchedules } = require('../../services/backupSchedules');
const { integer, scalar } = require('../../utils/catalogQuery');
const actor = (req) =>
  req.admin
    ? {
        id: String(req.admin._id || req.admin.id),
        username: req.admin.username,
        name: req.admin.name,
        role: req.admin.role,
      }
    : null;
const handle = (callback) => async (req, res) => {
  try {
    return await callback(req, res);
  } catch (error) {
    if (!error.status)
      console.error('[BACKUP] API failure', req.auditRequestId, error.code || error.message);
    return res
      .status(error.status || 500)
      .json({
        success: false,
        message: error.status ? error.message : 'Backup operation failed. Check the server logs.',
      });
  }
};
exports.guard = (req, res, next) =>
  ['admin', 'staffAdmin'].includes(req.admin?.role)
    ? next()
    : res
        .status(403)
        .json({ success: false, message: 'Backup management requires administrator access' });
exports.list = handle(async (req, res) => {
  let page, items, kind;
  try {
    page = integer(req.query.page, 1, 100000);
    items = integer(req.query.items, 20, 100);
    kind = scalar(req.query, 'kind');
  } catch (error) {
    error.status = 400;
    throw error;
  }
  return res.json({ success: true, ...(await service().list({ page, items, kind })) });
});
exports.schedules = handle(async (_req, res) =>
  res.json({ success: true, result: await readSchedules() })
);
exports.saveSchedules = handle(async (req, res) => {
  const result = await saveSchedules(req.body);
  req.auditContext = {
    action: 'backup.schedule-update',
    resource: { type: 'BackupSchedule' },
    summary: 'Updated monthly backup schedules',
    metadata: {
      timezone: result.timezone,
      DeviceHistory: result.DeviceHistory.cron,
      AuditLog: result.AuditLog.cron,
    },
  };
  return res.json({ success: true, result });
});
exports.run = handle(async (req, res) => {
  if (!TYPES.includes(req.body?.kind))
    return res.status(400).json({ success: false, message: 'Invalid backup collection' });
  const config = await readSchedules();
  const job = await service().start(req.body.kind, {
    actor: actor(req),
    timezone: config.timezone,
  });
  req.auditContext = {
    action: 'backup.start',
    resource: { type: 'BackupRecord', id: job.record._id },
    summary: 'Started archive and purge for closed months',
    metadata: { kind: req.body.kind, cutoff: job.record.cutoff },
  };
  return res.status(202).json({ success: true, result: job.record });
});
exports.restore = handle(async (req, res) => {
  const job = await service().restore(req.params.id, actor(req));
  req.auditContext = {
    action: 'backup.restore-start',
    resource: { type: 'BackupRecord', id: req.params.id },
    summary: 'Started restore without overwriting existing documents',
  };
  return res.status(202).json({ success: true, result: job.record });
});
exports.importLegacy = handle(async (req, res) => {
  const job = await service().importLegacy(req.params.id, actor(req));
  req.auditContext = {
    action: 'backup.import-start',
    resource: { type: 'BackupRecord', id: req.params.id },
    summary: 'Started conversion of legacy archive; source file and DB records retained',
  };
  return res.status(202).json({ success: true, result: job.record });
});
