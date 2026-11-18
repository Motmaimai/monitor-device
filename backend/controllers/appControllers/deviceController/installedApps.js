const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const ObjectID = require('mongodb').ObjectId;
const axios = require('axios');
const { loadSoftwareChecks, evaluateSoftware, newUnlicensedViolations, isProgramInventory } = require('@/utils/softwareHelper');

const installedAppsDevice = async (req, res) => {
  try {
    if (!ObjectID.isValid(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid device id' });
    const [checks, device] = await Promise.all([
      loadSoftwareChecks(), Model.findOne({ _id: req.params.id, removed: false }),
    ]);
    if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
    const network = device.networkInterfaces?.find((x) => x.default);
    if (!network?.ip4) return res.status(409).json({ success: false, message: 'No agent address available' });
    const agentPort = process.env.PORT_AGENT || 54321;
    const response = await axios.get(`http://${network.ip4}:${agentPort}/installed-apps`, { timeout: 30000 });
    const program = response.data?.result;
    if (response.data?.success === false || !isProgramInventory(program)) {
      return res.status(502).json({ success: false, message: 'Agent returned invalid software inventory' });
    }
    const { violations, hasUnlicensed } = evaluateSoftware(program, checks, device.licensedSoftware);
    const updated = await Model.findOneAndUpdate({ _id: device._id, removed: false, updated: device.updated },
      { $set: { program, softwareInfringement: hasUnlicensed, infringingSoftware: violations } }, { new: true }).exec();
    if (!updated) return res.status(409).json({ success: false, message: 'Device changed during scan; retry' });
    const history = updated.toObject();
    delete history._id;
    delete history.created;
    delete history.updated;
    await new DeviceHistory({ ...history, device: device._id }).save();
    for (const v of newUnlicensedViolations(violations, device.infringingSoftware)) {
      // Notification failures never change the result of a successful scan.
      void axios.post(`http://${network.ip4}:${agentPort}/hook/violation`, { message: v.detectedName },
        { timeout: 2000 }).catch(() => {});
    }
    return res.status(200).json({ success: true, result: program, violatedList: violations, message: 'Installed Apps device' });
  } catch (error) {
    return res.status(502).json({ success: false, message: error.message });
  }
};
module.exports = installedAppsDevice;
