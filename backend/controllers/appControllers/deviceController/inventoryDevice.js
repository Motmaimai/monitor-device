const { loadSoftwareChecks, evaluateSoftware, newUnlicensedViolations, isProgramInventory } = require('@/utils/softwareHelper');
const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const inventoryDevice = async (req, res) => {
  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ success: false, message: 'Inventory must be an object' });
    }
    if (req.body?.program !== undefined && !isProgramInventory(req.body.program)) {
      return res.status(400).json({ success: false, message: 'program must be an array' });
    }
    const device = await Model.findOne({ _id: req.params.id, removed: false });
    if (!device) return res.status(404).json({ success: false, message: 'Device not found' });
    const checks = await loadSoftwareChecks();
    const { violations, hasUnlicensed } = evaluateSoftware(req.body.program ?? device.program, checks, device.licensedSoftware);
    // Agent inventory cannot grant exceptions or overwrite server-owned decisions.
    const inventory = { ...req.body };
    for (const field of Object.keys(inventory)) {
      if (field.startsWith('$') || field.includes('.') ||
          ['_id', 'removed', 'created', 'updated', 'licensedSoftware', 'softwareInfringement', 'infringingSoftware', 'options', 'info'].includes(field)) delete inventory[field];
    }
    const updatedDevice = await Model.findOneAndUpdate(
      { _id: device._id, removed: false, updated: device.updated },
      { $set: { ...inventory, softwareInfringement: hasUnlicensed, infringingSoftware: violations } },
      { new: true, runValidators: true }
    ).exec();
    if (!updatedDevice) return res.status(409).json({ success: false, message: 'Device changed during scan; retry inventory' });
    return res.status(200).json({ success: true, result: updatedDevice,
      isViolated: hasUnlicensed, hasNewViolations: newUnlicensedViolations(violations, device.infringingSoftware).length > 0,
      violatedList: violations, message: 'Device inventory updated and checked successfully' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
module.exports = inventoryDevice;
