const mongoose = require('mongoose');
const store = require('../../services/auditStore');
const { auditQuery, present, csvCell } = require('../../utils/auditQuery');
const Model = () => mongoose.model('AuditLog');
const guard = (req, res, next) =>
  ['admin', 'staffAdmin'].includes(req.admin?.role)
    ? next()
    : res
        .status(403)
        .json({ success: false, message: 'Audit access requires an administrator role' });
async function list(req, res) {
  let parsed;
  try {
    parsed = auditQuery(req.query);
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
  const { filter, page, items } = parsed;
  const [docs, count, groups] = await Promise.all([
    Model()
      .find(filter)
      .sort({ timestamp: -1, _id: -1 })
      .skip((page - 1) * items)
      .limit(items)
      .lean(),
    Model().countDocuments(filter),
    Model().aggregate([{ $match: filter }, { $group: { _id: '$outcome', count: { $sum: 1 } } }]),
  ]);
  return res.json({
    success: true,
    result: docs.map(present),
    pagination: { page, items, count },
    summary: Object.fromEntries(groups.map((g) => [g._id || 'legacy', g.count])),
  });
}
async function read(req, res) {
  if (!mongoose.isValidObjectId(req.params.id))
    return res.status(400).json({ success: false, message: 'Invalid event ID' });
  const doc = await Model().findById(req.params.id).lean();
  if (!doc) return res.status(404).json({ success: false, message: 'Event not found' });
  req.auditContext = {
    action: 'audit-log.inspect',
    resource: { type: 'AuditLog', id: req.params.id },
    summary: 'Inspected audit event',
  };
  return res.json({ success: true, result: present(doc) });
}
async function exportCsv(req, res) {
  let parsed;
  try {
    parsed = auditQuery(req.query);
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
  const count = await Model().countDocuments(parsed.filter);
  if (count > 5000)
    return res
      .status(422)
      .json({ success: false, message: 'Export is limited to 5000 events. Narrow your filters.' });
  const docs = await Model()
    .find(parsed.filter)
    .sort({ timestamp: -1, _id: -1 })
    .limit(5001)
    .lean();
  if (docs.length > 5000)
    return res
      .status(422)
      .json({ success: false, message: 'Too many events; narrow your filters' });
  req.auditContext = {
    action: 'audit-log.export',
    resource: { type: 'AuditLog' },
    summary: 'Exported audit events',
    metadata: {
      count: docs.length,
      from: parsed.filter.timestamp.$gte,
      to: parsed.filter.timestamp.$lte,
      view: req.query.view || 'activity',
    },
  };
  const rows = docs
    .map(present)
    .map((d) => [
      d.timestamp,
      d.eventId || d._id,
      d.user?.username,
      d.action,
      d.resource?.label || d.resource?.id,
      d.outcome,
      d.request.ip,
      d.requestId,
    ]);
  const csv = [
    ['Timestamp', 'Event ID', 'Actor', 'Action', 'Resource', 'Outcome', 'IP', 'Request ID'],
    ...rows,
  ]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n');
  res.setHeader('Content-Disposition', 'attachment; filename="audit-events.csv"');
  res.type('text/csv');
  return res.send('\ufeff' + csv);
}
module.exports = {
  guard,
  list,
  read,
  exportCsv,
  health: (req, res) => res.json({ success: true, result: store.health() }),
};
