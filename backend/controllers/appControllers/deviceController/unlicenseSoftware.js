const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;
const { getAnnotatedViolations } = require('./softwareViolationService');

/* =========================================
 * API thu hồi bản quyền đã duyệt cho MỘT phần mềm trên MỘT thiết bị.
 * Sau khi thu hồi, phần mềm đó lại bị tính là vi phạm (nếu còn cài).
 *
 * POST /device/unlicense-software/:deviceId
 * body: { identify }
 * ========================================= */
const unlicenseSoftware = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { identify } = req.body || {};

    if (!deviceId || !ObjectID.isValid(deviceId)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing deviceId' });
    }
    if (!identify || !String(identify).trim()) {
      return res.status(400).json({ success: false, message: 'Missing software identify' });
    }

    const device = await Device.findOne({ _id: deviceId, removed: false });
    if (!device) {
      return res.status(404).json({ success: false, message: `Device not found: ${deviceId}` });
    }

    const key = String(identify).trim().toLowerCase();
    device.licensedSoftware = (device.licensedSoftware || []).filter(
      (e) => !(e.identify && e.identify.toLowerCase() === key)
    );

    // Tính lại vi phạm & cập nhật cờ softwareInfringement.
    const { violations, hasUnlicensed } = await getAnnotatedViolations(device);
    device.softwareInfringement = hasUnlicensed;
    await device.save();

    return res.status(200).json({
      success: true,
      deviceId,
      result: violations,
      message: `Removed license "${identify}" from device ${deviceId}`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = unlicenseSoftware;
