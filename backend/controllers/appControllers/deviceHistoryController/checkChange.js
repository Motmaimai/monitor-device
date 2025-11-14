const mongoose = require('mongoose');
const Model = mongoose.model('DeviceHistory');
const _ = require('lodash');

const checkChangeDevice = async (req, res) => {
  try {
    // Find document by id
    const deviceHistory = await Model.find({
      device: req.params.deviceId,
      removed: false,
      created: { $gte: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) },
    })
      .sort({ created: -1 })
      .populate();
    let diff = true;
    deviceHistory.forEach((device, index) => {
      let after = device.toObject();
      if (index > 0) {
        let before = deviceHistory[index - 1].toObject();
        diff = getChangedFields(after, before);
      }
    });
    return res.status(200).json({
      success: true,
      result: diff,
      message: 'Result check change',
    });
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

const getChangedFields = (obj1, obj2) => {
  const allKeys = _.union(Object.keys(obj1), Object.keys(obj2));
  let diff = true;
  for (let index = 0; index < allKeys.length; index++) {
    const key = allKeys[index];
    if (key != '_id' && key != 'updated' && key != 'created' && key != 'usb') {
      if (!_.isEqual(obj1[key], obj2[key])) {
        diff = false;
        break;
      }
    }
  }
  return diff;
};

module.exports = checkChangeDevice;
