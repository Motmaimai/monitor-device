const { loadSoftwareChecks, normalizeAppName, matchSoftware } = require('@/utils/softwareHelper');
const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const ObjectID = require('mongodb').ObjectId;

/* ========================
 * API báo cáo
 * ======================== */
const summarySoftwareViolation = async (req, res) => {
  try {
    /**
     * 1. Lấy danh sách phần mềm từ thiết bị
     */
    const pipeline = [
      {
        $match: {
          removed: false,
        },
      },
      { $unwind: '$program' },
      {
        $project: {
          deviceId: '$_id',
          rawName: { $ifNull: ['$program.DisplayName', '$program.appName'] },
        },
      },
    ];

    const rawApps = await Device.aggregate(pipeline).exec();

    /**
     * 2. Load software check
     */
    const softwareChecks = await loadSoftwareChecks();

    /**
     * 3. Gom nhóm app vi phạm
     */
    const violationMap = new Map();

    for (const item of rawApps) {
      const canonicalName = normalizeAppName(item.rawName);
      if (!canonicalName) continue;

      const matched = matchSoftware(canonicalName, softwareChecks);
      if (!matched) continue; // ❌ không vi phạm

      if (!violationMap.has(canonicalName)) {
        violationMap.set(canonicalName, {
          appName: canonicalName,
          identify: matched.identify,
          levelViolation: matched.levelViolation,
          devices: new Set(),
        });
      }

      violationMap.get(canonicalName).devices.add(String(item.deviceId));
    }

    /**
     * 4. Chuẩn hoá dữ liệu trả về
     */
    const result = Array.from(violationMap.values()).map((v) => ({
      appName: v.appName,
      identify: v.identify,
      levelViolation: v.levelViolation,
      deviceCount: v.devices.size,
    }));

    /**
     * 5. Sort theo mức độ / số lượng
     */
    result.sort((a, b) => b.deviceCount - a.deviceCount);

    return res.status(200).json({
      success: true,
      result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      error,
    });
  }
};

module.exports = summarySoftwareViolation;
