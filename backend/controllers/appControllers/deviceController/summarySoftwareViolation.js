const { loadSoftwareChecks, evaluateSoftware } = require('@/utils/softwareHelper');
const mongoose = require('mongoose');
const Device = mongoose.model('Device');

const summarySoftwareViolation = async (req, res) => {
  try {
    const checks = await loadSoftwareChecks();
    const groups = new Map();
    const cursor = Device.find({ removed: false }).select('program licensedSoftware').lean().cursor();
    for await (const device of cursor) {
      const { violations } = evaluateSoftware(device.program, checks, device.licensedSoftware);
      for (const v of violations.filter((v) => !v.isLicensed)) {
        const groupKey = JSON.stringify([v.softwareCheckId || v.identify, v.appName]);
        if (!groups.has(groupKey)) groups.set(groupKey, { appName: v.appName, identify: v.identify,
          levelViolation: v.levelViolation, softwareCheckId: v.softwareCheckId, match: v.match, devices: new Set() });
        groups.get(groupKey).devices.add(String(device._id));
      }
    }
    const result = [...groups.values()].map(({ devices, ...v }) => ({ ...v, deviceCount: devices.size }))
      .sort((a, b) => b.deviceCount - a.deviceCount);
    return res.status(200).json({ success: true, result });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
module.exports = summarySoftwareViolation;
