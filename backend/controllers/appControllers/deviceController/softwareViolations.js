const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;
const { getAnnotatedViolations } = require('./softwareViolationService');

/* =========================================
 * API lấy danh sách app vi phạm theo deviceId
 * Mỗi vi phạm kèm trạng thái bản quyền (isLicensed) để UI biết
 * máy nào đã được duyệt bản quyền và không cần cảnh báo nữa.
 * ========================================= */
const softwareViolations = async (req, res) => {
  try {
    const { deviceId } = req.params;

    // 1. Validate deviceId
    if (!deviceId || !ObjectID.isValid(deviceId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing deviceId',
      });
    }

    // 2. Lấy thiết bị (chỉ các trường cần cho việc tính vi phạm)
    const device = await Device.findOne({ _id: deviceId, removed: false })
      .select('program licensedSoftware')
      .lean();

    if (!device) {
      return res.status(404).json({
        success: false,
        message: `Device not found: ${deviceId}`,
      });
    }

    // 3. Tính vi phạm + gắn trạng thái bản quyền
    const { violations } = await getAnnotatedViolations(device);

    return res.status(200).json({
      success: true,
      deviceId,
      result: violations,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      error,
    });
  }
};

module.exports = softwareViolations;
