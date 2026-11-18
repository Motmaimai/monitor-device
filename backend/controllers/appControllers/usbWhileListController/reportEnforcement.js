const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;
const { logUsbAudit } = require('./usbAudit');

// The agent may only move the ENFORCEMENT dimension. It can never change the
// server `status` (the decision) — that stays admin-only.
const ALLOWED_STATES = new Set(['APPLYING', 'APPLIED', 'ENFORCEMENT_FAILED']);

/**
 * Agent reports whether it actually applied the current policy for one device on
 * one machine. APPLIED is set here and only here, so "usable" never means merely
 * "approved on the server".
 */
const reportEnforcement = async (req, res) => {
  try {
    const device = req.params.device;
    const { usbId, state } = req.body || {};
    const error = typeof req.body?.error === 'string' ? req.body.error.slice(0, 500) : '';

    if (!device || !ObjectID.isValid(device)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing device id' });
    }
    if (!usbId || typeof usbId !== 'string' || !ALLOWED_STATES.has(state)) {
      return res.status(400).json({ success: false, message: 'usbId and a valid enforcement state are required' });
    }

    const now = new Date();
    const set = {
      'enforcement.state': state,
      'enforcement.lastSyncAt': now,
      'enforcement.error': state === 'ENFORCEMENT_FAILED' ? error || 'Enforcement failed' : null,
    };
    if (state === 'APPLIED') set['enforcement.appliedAt'] = now;

    const updated = await UsbWhitelist.findOneAndUpdate(
      { device, usbId, removed: false },
      { $set: set },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'No USB record for this device/usbId' });
    }

    // Only failures are audited, to avoid flooding the log with routine APPLIED reports.
    if (state === 'ENFORCEMENT_FAILED') {
      await logUsbAudit({ req, action: 'enforcement_failed', usb: updated, reason: error });
    }

    return res.status(200).json({ success: true, result: { usbId, state } });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = reportEnforcement;
