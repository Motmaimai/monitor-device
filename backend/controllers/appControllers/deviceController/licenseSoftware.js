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
    const { identify, appName, note, softwareCheckId } = req.body || {};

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

    const previousLicenses = JSON.parse(JSON.stringify(device.licensedSoftware || []));
    const key = String(identify).trim();
    if (softwareCheckId && !ObjectID.isValid(softwareCheckId)) {
      return res.status(400).json({ success: false, message: 'Invalid software rule id' });
    }
    const check = await mongoose.model('SoftwareCheck').findOne({ removed: false,
      ...(softwareCheckId ? { _id: softwareCheckId } : { identify: key }) }).select('_id identify').lean();
    if (!check) return res.status(404).json({ success: false, message: 'Software rule not found' });
    const approvedBy = approverName(req.admin);
    device.licensedSoftware = device.licensedSoftware || [];

    const existing = device.licensedSoftware.find(
      (e) => e.softwareCheckId ? String(e.softwareCheckId) === String(check._id)
        : e.identify && e.identify.toLowerCase() === key.toLowerCase()
    );
    if (existing) {
      existing.softwareCheckId = check._id;
      existing.identify = check.identify;
      if (note !== undefined) existing.note = note;
      if (appName) existing.appName = appName;
      existing.approvedBy = approvedBy;
      existing.approvedAt = new Date();
    } else {
      device.licensedSoftware.push({
        identify: check.identify,
        softwareCheckId: check._id,
        appName: appName || '',
        note: note || '',
        approvedBy,
        approvedAt: new Date(),
      });
    }

    // Tính lại vi phạm & cập nhật cờ softwareInfringement cho đúng số liệu dashboard.
    const { violations, hasUnlicensed } = await getAnnotatedViolations(device);
    device.softwareInfringement = hasUnlicensed;
    device.infringingSoftware = violations;
    await device.save();
    req.auditContext = { action: 'device.license-software', resource: { type: 'Device', id: String(deviceId), label: device.osInfo?.hostname }, summary: 'Approved software license exception',
      changes: [{ field: 'licensedSoftware', before: previousLicenses, after: JSON.parse(JSON.stringify(device.licensedSoftware || [])) }], metadata: { identify: key, softwareCheckId: softwareCheckId || null, evidence: 'Saved document state; concurrent device updates are not transactionally serialized' } };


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
