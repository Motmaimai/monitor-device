const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;

/**
 * The user (via the desktop → agent) explicitly asks for a device to be
 * approved. This only annotates who asked and when; it does NOT grant access and
 * does NOT change the pending status. Because rows are unique per {device,usbId}
 * and this only updates an existing pending row, a reconnect or desktop restart
 * cannot create a duplicate request.
 *
 * `requestedBy` is a Windows username supplied by the client — it is untrusted,
 * stored only as a hint, and tagged with its source. It never affects the
 * decision.
 */
const requestAccess = async (req, res) => {
  try {
    const device = req.params.device;
    const { usbId } = req.body || {};
    const requestedBy = typeof req.body?.requestedBy === 'string' ? req.body.requestedBy.trim().slice(0, 100) : '';

    if (!device || !ObjectID.isValid(device)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing device id' });
    }
    if (!usbId || typeof usbId !== 'string') {
      return res.status(400).json({ success: false, message: 'usbId is required' });
    }

    const updated = await UsbWhitelist.findOneAndUpdate(
      { device, usbId, removed: false, status: 'pending' },
      {
        $set: {
          requestedBy: requestedBy || undefined,
          requestedBySource: requestedBy ? 'windows-user' : 'desktop',
          requestedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!updated) {
      const exists = await UsbWhitelist.findOne({ device, usbId, removed: false }).lean();
      if (!exists) {
        return res.status(404).json({
          success: false,
          message: 'This device has not been recorded yet; the agent must report it first.',
        });
      }
      // Already decided (approved/rejected/revoked): report the current state idempotently.
      return res.status(200).json({
        success: true,
        result: { status: exists.status },
        message: `Request already processed (status: ${exists.status}).`,
      });
    }

    return res.status(200).json({
      success: true,
      result: { status: updated.status },
      message: 'Request submitted; awaiting admin approval. The device stays blocked until approved and applied.',
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = requestAccess;
