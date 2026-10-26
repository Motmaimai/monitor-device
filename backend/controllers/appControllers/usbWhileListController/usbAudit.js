const mongoose = require('mongoose');
const AuditLog = mongoose.model('AuditLog');

/**
 * Append a USB security-decision entry to the shared AuditLog, reusing its
 * generic {user, request, response} shape. Never throws into the caller: an
 * audit write must not fail the security operation it is recording, but the
 * failure is surfaced in the server log.
 */
async function logUsbAudit({ admin, action, usb, reason, extra }) {
  try {
    await AuditLog.create({
      timestamp: new Date(),
      user: admin
        ? { id: admin._id, name: [admin.name, admin.surname].filter(Boolean).join(' ').trim(), role: admin.role }
        : { source: 'agent' },
      request: {
        category: 'usb',
        action,
        usbId: usb?.usbId,
        usb: usb?._id,
        device: usb?.device,
        reason: reason || null,
        ...(extra || {}),
      },
      response: {
        status: usb?.status,
        enforcement: usb?.enforcement?.state,
      },
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[usbAudit] failed to write audit log:', err.message);
  }
}

module.exports = { logUsbAudit };
