const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const { loadSoftwareChecks, evaluateSoftware } = require('@/utils/softwareHelper');

const checkInstalledSoftware = async (req, res) => {
  try {
    const checks = await loadSoftwareChecks();
    const result = [];
    const cursor = Device.find({ removed: false }).select('program licensedSoftware info networkInterfaces').lean().cursor();
    for await (const device of cursor) {
      const programs = (Array.isArray(device.program) ? device.program : []).filter((program) =>
        evaluateSoftware([program], checks, device.licensedSoftware).hasUnlicensed);
      if (!programs.length) continue;
      const network = device.networkInterfaces?.find((n) => n.default);
      result.push({ _id: device._id, info: device.info, ip4: network?.ip4, mac: network?.mac, programs });
    }
    return res.status(200).json({ success: true, result, message: 'Software policy evaluated successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
module.exports = checkInstalledSoftware;
