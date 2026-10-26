const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;
const { logUsbAudit } = require('./usbAudit');

/**
 * Admin approves a pending USB access request.
 *
 * Race-safe: the status transition is a single conditional update
 * ({ _id, status: 'pending' } → 'approved'), so two admins acting on the same
 * request cannot both succeed, and an already-decided request is not re-approved
 * outside the proper flow. APPROVED is a server decision only — the device is
 * NOT usable until the agent reports enforcement APPLIED.
 */
const approve = async (req, res) => {
  try {
    const { id } = req.params;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    if (!id || !ObjectID.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid request id' });
    }

    const admin = req.admin;
    const updated = await UsbWhitelist.findOneAndUpdate(
      { _id: id, removed: false, status: 'pending' },
      {
        $set: {
          status: 'approved',
          isCheck: true,
          decidedBy: admin?._id,
          decidedByName: admin ? [admin.name, admin.surname].filter(Boolean).join(' ').trim() : '',
          decidedAt: new Date(),
          decisionReason: reason,
          // Reset the agent dimension: the agent must re-apply and report APPLIED.
          'enforcement.state': 'DISCOVERED',
          'enforcement.error': null,
        },
      },
      { new: true }
    );

    if (!updated) {
      // Either not found, or not in 'pending' (already approved/rejected/revoked).
      const exists = await UsbWhitelist.findOne({ _id: id, removed: false }).lean();
      if (!exists) return res.status(404).json({ success: false, message: 'Request not found' });
      return res.status(409).json({
        success: false,
        message: `Request is not pending (current status: ${exists.status})`,
        result: { status: exists.status },
      });
    }

    await logUsbAudit({ admin, action: 'approve', usb: updated, reason });

    return res.status(200).json({
      success: true,
      result: updated,
      message: 'USB access approved. The device becomes usable only after the agent applies the policy.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = approve;
