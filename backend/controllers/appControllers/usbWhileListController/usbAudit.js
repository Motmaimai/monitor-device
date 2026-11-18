const { randomUUID } = require('node:crypto');
const store = require('../../../services/auditStore');
async function logUsbAudit({ req, admin, action, usb, reason, extra }) {
  const context = {
    category: 'security',
    action: 'usb.' + action,
    resource: { type: 'USB', id: String(usb?._id || ''), label: usb?.usbId },
    summary: 'USB policy: ' + action,
    metadata: {
      reason,
      device: String(usb?.device || ''),
      status: usb?.status,
      enforcement: usb?.enforcement?.state,
      reportedByAgent: !admin,
      ...(extra || {}),
    },
    ...(action === 'enforcement_failed' ? { outcome: 'failure' } : {}),
  };
  if (req) {
    req.auditContext = context;
    return;
  }
  try {
    await store.write({
      schemaVersion: 2,
      eventId: randomUUID(),
      timestamp: new Date(),
      created: new Date(),
      category: 'security',
      source: admin ? 'backend' : 'agent-report',
      user: admin
        ? { id: String(admin._id), name: admin.name, username: admin.username, role: admin.role }
        : null,
      outcome: context.outcome || 'success',
      severity: context.outcome ? 'warning' : 'info',
      ...context,
    });
  } catch (error) {
    console.error('[AUDIT] USB event persistence failed', error.code || error.message);
  }
}
module.exports = { logUsbAudit };
