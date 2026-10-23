const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const { buildDeviceSearch, DeviceSearchError } = require('@/utils/deviceSearch');
const { onlineFilter } = require('@/utils/deviceStatus');

// Counters shown above the device table. Uses the exact filter of device/list so the numbers
// always describe the rows in the table.
const summaryCount = async (req, res) => {
  try {
    const now = Date.now();
    const search = { $and: [buildDeviceSearch(req.query, now), { removed: false }] };

    const [online, infringement] = await Promise.all([
      Model.countDocuments({ $and: [...search.$and, onlineFilter(now)] }),
      Model.countDocuments({ $and: [...search.$and, { softwareInfringement: true }] }),
    ]);

    return res.status(200).json({
      success: true,
      result: { online, infringement },
      message: 'Successfully counted devices',
    });
  } catch (error) {
    if (error instanceof DeviceSearchError) {
      return res.status(400).json({ success: false, result: null, message: error.message });
    }
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
    });
  }
};

module.exports = summaryCount;
