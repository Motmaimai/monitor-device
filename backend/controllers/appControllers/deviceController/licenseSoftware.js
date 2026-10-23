const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;
const { getAnnotatedViolations } = require('./softwareViolationService');

/**
 * Tên người duyệt lấy từ phiên đăng nhập (req.admin), không tin client gửi lên.
 */
function approverName(admin) {
  if (!admin) return 'system';
  const full = [admin.name, admin.surname].filter(Boolean).join(' ').trim();
  return full || admin.username || admin.email || 'system';
}

/* =========================================
 * API duyệt bản quyền cho MỘT phần mềm trên MỘT thiết bị.
 * Sau khi duyệt, phần mềm đó không còn bị tính là vi phạm trên thiết bị này.
 *
 * POST /device/license-software/:deviceId
 * body: { identify, appName?, note? }
 * ========================================= */
const licenseSoftware = async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { identify, appName, note } = req.body || {};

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

    const key = String(identify).trim();
    const approvedBy = approverName(req.admin);
    device.licensedSoftware = device.licensedSoftware || [];

    const existing = device.licensedSoftware.find(
      (e) => e.identify && e.identify.toLowerCase() === key.toLowerCase()
    );
    if (existing) {
      if (note !== undefined) existing.note = note;
      if (appName) existing.appName = appName;
      existing.approvedBy = approvedBy;
      existing.approvedAt = new Date();
    } else {
      device.licensedSoftware.push({
        identify: key,
        appName: appName || '',
        note: note || '',
        approvedBy,
        approvedAt: new Date(),
      });
    }

    // Tính lại vi phạm & cập nhật cờ softwareInfringement cho đúng số liệu dashboard.
    const { violations, hasUnlicensed } = await getAnnotatedViolations(device);
    device.softwareInfringement = hasUnlicensed;
    await device.save();

    return res.status(200).json({
      success: true,
      deviceId,
      result: violations,
      message: `Licensed "${key}" for device ${deviceId}`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = licenseSoftware;
