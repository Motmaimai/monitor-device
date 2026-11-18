const { escapeRegex, scalar, integer } = require('./catalogQuery');
const { safe } = require('./auditEvent');
function auditQuery(query) {
  const filter = {};
  const view = scalar(query, 'view') || 'activity';
  if (!['activity', 'legacy', 'all'].includes(view)) throw new Error('Invalid audit view');
  if (view === 'activity') filter.schemaVersion = 2;
  if (view === 'legacy') filter.schemaVersion = { $ne: 2 };
  const start = scalar(query, 'from') || new Date(Date.now() - 7 * 86400000).toISOString();
  const end = scalar(query, 'to') || new Date().toISOString();
  if (
    !Number.isFinite(Date.parse(start)) ||
    !Number.isFinite(Date.parse(end)) ||
    Date.parse(start) > Date.parse(end)
  )
    throw new Error('Invalid date range');
  filter.timestamp = { $gte: new Date(start), $lte: new Date(end) };
  for (const [key, field] of Object.entries({
    actor: 'user.username',
    action: 'action',
    resource: 'resource.id',
    ip: 'request.ip',
  })) {
    const value = scalar(query, key);
    if (value) filter[field] = { $regex: escapeRegex(value), $options: 'i' };
  }
  const outcome = scalar(query, 'outcome');
  if (outcome) {
    if (!['success', 'failure', 'denied', 'interrupted'].includes(outcome))
      throw new Error('Invalid outcome');
    filter.outcome = outcome;
  }
  const q = scalar(query, 'q');
  if (q)
    filter.$or = [
      'summary',
      'action',
      'resource.label',
      'resource.id',
      'requestId',
      'user.username',
      'request.path',
    ].map((field) => ({ [field]: { $regex: escapeRegex(q), $options: 'i' } }));
  return { filter, page: integer(query.page, 1, 100000), items: integer(query.items, 20, 100) };
}
function present(doc) {
  const legacy = doc.schemaVersion !== 2;
  // Never re-expose historical raw request bodies, queries, cookies or response payloads.
  return safe({
    _id: String(doc._id),
    schemaVersion: doc.schemaVersion || 1,
    legacy,
    eventId: doc.eventId,
    requestId: doc.requestId,
    timestamp: doc.timestamp || doc.created,
    source: doc.source || 'legacy',
    user: doc.user
      ? { id: doc.user.id, name: doc.user.name, username: doc.user.username, role: doc.user.role }
      : null,
    category: doc.category || 'access',
    action: doc.action || `${doc.request?.method || ''} request`,
    resource: doc.resource,
    outcome: legacy ? 'legacy' : doc.outcome,
    summary: doc.summary || String(doc.request?.path || '').split('?')[0],
    changes: legacy ? [] : doc.changes,
    metadata: legacy
      ? { evidence: 'Historical access record; no verified field changes' }
      : doc.metadata,
    request: {
      method: doc.request?.method,
      path: String(doc.request?.path || '').split('?')[0],
      ip: doc.request?.ip,
      userAgent: doc.request?.userAgent,
    },
    response: {
      statusCode: doc.response?.statusCode,
      durationMs: doc.response?.durationMs,
      failureCode: doc.response?.failureCode,
    },
  });
}
const csvCell = (value) =>
  '"' +
  String(value ?? '')
    .replace(/^(?:\s*[=+@\-]|[\t\r\n])/, "'$&")
    .replace(/"/g, '""') +
  '"';
module.exports = { auditQuery, present, csvCell };
