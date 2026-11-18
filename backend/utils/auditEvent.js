const { randomUUID } = require('node:crypto');
const secret = /password|passwd|token|secret|authorization|cookie|private.?key|api.?key|credential|connection.?string/i;
function safe(value, depth = 0) {
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (depth > 8) return '[depth limit]';
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return String(value).slice(0, 1000);
  if (typeof value.toHexString === 'function') return value.toHexString();
  if (Array.isArray(value))
    return value
      .slice(0, 30)
      .map((v) => safe(v, depth + 1))
      .concat(value.length > 30 ? ['[truncated]'] : []);
  return Object.fromEntries(
    Object.entries(value)
      .slice(0, 50)
      .map(([k, v]) => [k, secret.test(k) ? '[redacted]' : safe(v, depth + 1)])
  );
}
const fields = {
  Admin: ['username', 'name', 'surname', 'role', 'enabled', 'access', 'option', 'removed'],
  Device: ['info', 'removed'],
  Factory: ['name', 'removed'],
  Part: ['name', 'removed'],
  ToolVersion: ['title', 'version', 'note', 'windows', 'file', 'removed'],
  SoftwareCheck: [
    'identify',
    'keywords',
    'publishers',
    'identifiers',
    'productUrls',
    'versionMin',
    'versionMax',
    'excludes',
    'isCheck',
    'levelViolation',
    'note',
    'removed',
  ],
};
function snapshot(model, document) {
  const obj = document?.toObject ? document.toObject() : document;
  return Object.fromEntries((fields[model] || []).map((key) => [key, safe(obj?.[key] ?? null)]));
}
function changes(before, after) {
  return [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
    .filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .map((field) => ({ field, before: before?.[field] ?? null, after: after?.[field] ?? null }));
}
function eventFor(req, res, start, body, aborted = false) {
  const path = String(req.originalUrl || req.url || '').split('?')[0];
  if (!/^\/api(?:\/|$)/.test(path) && !(req.auditContext?.action && /^\/api-public\//.test(path)))
    return null;
  const context = req.auditContext || {};
  const failed = aborted || res.statusCode >= 400 || body?.success === false;
  const auth = /\/(login|logout|register|resetpassword|reset-password)(\/|$)/i.test(path);
  const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (!failed && !auth && !context.action && (!mutation || /\/preview(?:\/|$)/.test(path)))
    return null;
  const segments = path.split('/').filter(Boolean);
  const module = segments[1] || 'system';
  const operation = segments[2] || req.method.toLowerCase();
  const outcome =
    context.outcome ||
    (aborted
      ? 'interrupted'
      : [401, 403].includes(res.statusCode)
      ? 'denied'
      : failed
      ? 'failure'
      : 'success');
  const user = req.admin
    ? {
        id: String(req.admin._id || req.admin.id),
        name: req.admin.name,
        username: req.admin.username,
        role: req.admin.role,
      }
    : null;
  return safe({
    schemaVersion: 2,
    eventId: randomUUID(),
    requestId: req.auditRequestId,
    timestamp: new Date(),
    created: new Date(),
    source: 'http',
    user:
      user ||
      (auth && body?.success && body?.result
        ? {
            id: String(body.result._id || ''),
            username: body.result.username,
            name: body.result.name,
            role: body.result.role,
          }
        : null),
    category:
      context.category ||
      (auth ? 'authentication' : outcome === 'denied' ? 'security' : 'administration'),
    action: context.action || `${module}.${operation}`,
    resource: context.resource || {
      type: module,
      id: req.params?.id || req.params?.deviceId || null,
    },
    outcome,
    severity: outcome === 'success' ? 'info' : 'warning',
    summary: context.summary || `${req.method} ${module} / ${operation}`,
    changes: context.changes || [],
    metadata: {
      ...(context.metadata || {}),
      ...(auth && !user && !body?.success && typeof req.body?.username === 'string'
        ? { attemptedUsername: req.body.username.slice(0, 128), actorVerified: false }
        : {}),
    },
    request: {
      method: req.method,
      path,
      ip: (req.ip || req.socket?.remoteAddress || '').replace(/^::ffff:/, ''),
      userAgent: req.headers?.['user-agent'],
    },
    response: {
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
      aborted,
      failureCode: failed
        ? {
            400: 'validation_error',
            401: 'unauthenticated',
            403: 'forbidden',
            404: 'not_found',
            409: 'conflict',
            422: 'validation_error',
          }[res.statusCode] || (res.statusCode >= 500 ? 'server_error' : 'operation_failed')
        : undefined,
    },
  });
}
module.exports = { safe, fields, snapshot, changes, eventFor };
