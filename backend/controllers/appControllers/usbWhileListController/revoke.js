const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;
const { logUsbAudit } = require('./usbAudit');

/**
 * Admin revokes a previously approved USB device. Only an 'approved' row can be
 * revoked. Future access is denied; the agent applies the revocation on its next
 * sync / next time the device is seen. Revoking does NOT force-close file handles
 * already open on a currently-mounted volume — that limit is enforced/reported by
 * the agent, not assumed here.
 */
const revoke = async (req, res) => {
  try {
    const { id } = req.params;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    if (!id || !ObjectID.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid request id' });
    }

    const admin = req.admin;
    const updated = await UsbWhitelist.findOneAndUpdate(
      { _id: id, removed: false, status: 'approved' },
      {
        $set: {
          status: 'revoked',
          isCheck: false,
          decidedBy: admin?._id,
          decidedByName: admin ? [admin.name, admin.surname].filter(Boolean).join(' ').trim() : '',
          decidedAt: new Date(),
          decisionReason: reason,
          // Agent must re-apply (block) and report; not applied until it does.
          'enforcement.state': 'DISCOVERED',
          'enforcement.error': null,
        },
      },
      { new: true }
    );

    if (!updated) {
      const exists = await UsbWhitelist.findOne({ _id: id, removed: false }).lean();
      if (!exists) return res.status(404).json({ success: false, message: 'Device not found' });
      return res.status(409).json({
        success: false,
        message: `Only an approved device can be revoked (current status: ${exists.status})`,
        result: { status: exists.status },
      });
    }

    await logUsbAudit({ req, admin, action: 'revoke', usb: updated, reason });

    return res.status(200).json({
      success: true,
      result: updated,
      message: 'USB access revoked. The agent will block the device on its next sync.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = revoke;
