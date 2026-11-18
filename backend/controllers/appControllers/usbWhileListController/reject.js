const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;
const { logUsbAudit } = require('./usbAudit');

/**
 * Admin rejects a pending USB access request. The device stays blocked; a
 * rejected request never auto-transitions to allowed.
 */
const reject = async (req, res) => {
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
          status: 'rejected',
          isCheck: false,
          decidedBy: admin?._id,
          decidedByName: admin ? [admin.name, admin.surname].filter(Boolean).join(' ').trim() : '',
          decidedAt: new Date(),
          decisionReason: reason,
        },
      },
      { new: true }
    );

    if (!updated) {
      const exists = await UsbWhitelist.findOne({ _id: id, removed: false }).lean();
      if (!exists) return res.status(404).json({ success: false, message: 'Request not found' });
      return res.status(409).json({
        success: false,
        message: `Request is not pending (current status: ${exists.status})`,
        result: { status: exists.status },
      });
    }

    await logUsbAudit({ req, admin, action: 'reject', usb: updated, reason });

    return res.status(200).json({ success: true, result: updated, message: 'USB access request rejected.' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = reject;
