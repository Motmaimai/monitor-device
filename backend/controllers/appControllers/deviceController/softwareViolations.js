const { loadSoftwareChecks, normalizeAppName, matchSoftware } = require('@/utils/softwareHelper');
const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;

/* =========================================
 * API lấy danh sách app vi phạm theo deviceId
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

    /**
     * 2. Lấy danh sách phần mềm CHỈ CỦA THIẾT BỊ ĐÓ
     */
    const pipeline = [
      {
        $match: {
          _id: new ObjectID(deviceId),
          removed: false,
        },
      },
      { $unwind: '$program' },
      {
        $project: {
          rawName: { $ifNull: ['$program.DisplayName', '$program.appName'] },
        },
      },
    ];

    const rawApps = await Device.aggregate(pipeline).exec();

    if (!rawApps || rawApps.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Device not found or has no programs',
      });
    }

    /**
     * 3. Load software check
     */
    const softwareChecks = await loadSoftwareChecks();

    /**
     * 4. Kiểm tra và lọc app vi phạm của thiết bị
     */
    const violations = [];

    for (const item of rawApps) {
      const canonicalName = normalizeAppName(item.rawName);
      if (!canonicalName) continue;

      const matched = matchSoftware(canonicalName, softwareChecks);
      if (!matched) continue; // ❌ không vi phạm

      // Tránh trùng lặp nếu thiết bị có nhiều entry trùng tên app
      const isExist = violations.some((v) => v.appName === canonicalName);
      if (!isExist) {
        violations.push({
          appName: canonicalName,
          identify: matched.identify,
          levelViolation: matched.levelViolation,
        });
      }
    }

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