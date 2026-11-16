const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;

/**
 * The enforcement set for one machine: the agent pulls this and default-denies
 * anything not explicitly allowed here. `allow` is true only for an approved
 * device, so pending/rejected/revoked all resolve to blocked on the agent.
 */
const policies = async (req, res) => {
  try {
    const device = req.params.device;
    if (!device || !ObjectID.isValid(device)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing device id' });
    }

    const rows = await UsbWhitelist.find({ device, removed: false })
      .select('usbId vendorId productId serialNumber status identityConfidence isCheck')
      .lean();

    // STRICT: allow only an approved device whose physical identity is VERIFIED (genuine serial).
    // AMBIGUOUS/UNSUPPORTED rows never resolve to allow, so one approval cannot cover every
    // serial-less unit of the same model. pending/rejected/revoked also resolve to blocked.
    const list = rows.map((r) => ({
      usbId: r.usbId,
      vendorId: r.vendorId,
      productId: r.productId,
      serialNumber: r.serialNumber || '',
      identityConfidence: r.identityConfidence || (r.serialNumber ? 'VERIFIED' : 'AMBIGUOUS'),
      allow: r.isCheck === true && r.status === 'approved' && (r.identityConfidence || (r.serialNumber ? 'VERIFIED' : 'AMBIGUOUS')) === 'VERIFIED',
    }));

    return res.status(200).json({
      success: true,
      result: { device, generatedAt: new Date().toISOString(), policies: list },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = policies;
