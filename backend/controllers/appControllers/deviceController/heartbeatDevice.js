const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const heartbeatDevice = async (req, res) => {
  const { online, version } = req.body || {};
  if (typeof online !== 'boolean' || (version !== undefined &&
      (typeof version !== 'string' || version.length > 80 || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)))) {
    return res.status(400).json({ success: false, result: null, message: 'Invalid heartbeat status or agent version' });
  }
  try {
    // Find document by id
    const device = await Model.findOne({ _id: req.params.id, removed: false });

    // If no results found, return document not found
    if (!device) {
      return res.status(200).json({
        success: false,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      const result = await Model.findOneAndUpdate(
        { _id: req.params.id, removed: false },
        {
          $set: {
            isOnline: online,
            lastSeen: new Date(),
            ...(version !== undefined ? { 'info.version': version } : {}),
          },
        },
        {
          new: true,
        }
      ).exec();
      return res.status(200).json({
        success: true,
        result: result,
        message: 'Device update status successfully',
      });
    }
  } catch (error) {
    // Server Error
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = heartbeatDevice;
