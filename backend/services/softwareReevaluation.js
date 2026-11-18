const mongoose = require('mongoose');
const { loadSoftwareChecks, evaluateSoftware } = require('../utils/softwareHelper');

let pending = false;
let running = false;

// Coalesced, bounded-memory refresh of existing inventory after a rule edit.
// Reads live rules again if another edit arrives while a pass is running.
async function drain() {
  if (running) return;
  running = true;
  try {
    while (pending) {
      pending = false;
      const checks = await loadSoftwareChecks();
      const Device = mongoose.model('Device');
      const cursor = Device.find({ removed: false }).select('program licensedSoftware updated').lean().cursor();
      for await (const device of cursor) {
        const { violations, hasUnlicensed } = evaluateSoftware(device.program, checks, device.licensedSoftware);
        // Do not overwrite an inventory/license update that arrived during evaluation.
        await Device.updateOne({ _id: device._id, removed: false, updated: device.updated },
          { $set: { softwareInfringement: hasUnlicensed, infringingSoftware: violations } });
      }
    }
  } catch (error) {
    pending = true;
    console.error('[SoftwareCheck] Re-evaluation failed:', error.message);
  } finally {
    running = false;
    if (pending) setTimeout(() => void drain(), 30000).unref();
  }
}

function scheduleSoftwareReevaluation() {
  pending = true;
  setImmediate(() => void drain());
}

module.exports = { scheduleSoftwareReevaluation };
