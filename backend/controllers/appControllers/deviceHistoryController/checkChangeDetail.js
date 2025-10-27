const mongoose = require('mongoose');
const Model = mongoose.model('DeviceHistory');
const _ = require('lodash');

const checkChangeDetailDevice = async (req, res) => {
  try {
    // Find document by id
    const deviceHistory = await Model.find({ device: req.params.deviceId, removed: false })
      .limit(10)
      .sort({ updated: 'desc' })
      .populate();
    let arrayDiff = [];
    deviceHistory.forEach((device, index) => {
      let after = device.toObject();
      if (index > 0) {
        let before = deviceHistory[index - 1].toObject();

        let diff = getChangedFields(after, before);
        arrayDiff.push({
          after: after.updated,
          before: before.updated,
          diff: diff,
        });
      }
    });
    return res.status(200).json({
      success: true,
      result: arrayDiff,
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
  const diff = {};
  const allKeys = _.union(Object.keys(obj1), Object.keys(obj2));

  allKeys.forEach((key) => {
    if (key != '_id' && key != 'updated' && key != 'created' && key != 'usb') {
      if (!_.isEqual(obj1[key], obj2[key])) {
        diff[key] = { old: obj1[key], new: obj2[key] };
      }
      if (key == 'program') {
        let program1 = obj1[key];
        let program2 = obj2[key];

        const { onlyInA, onlyInB } = diffObjects(program1, program2, [
          'appIdentifier',
          'DisplayName',
        ]);
        diff[key] = { old: onlyInA, new: onlyInB };
      }
    }
  });

  return diff;
};

const diffObjects = (arrA, arrB, keys) => {
  const isEqualByKeys = (a, b) => keys.every((k) => a[k] === b[k]);

  const onlyInA = arrA.filter((a) => !arrB.some((b) => isEqualByKeys(a, b)));
  const onlyInB = arrB.filter((b) => !arrA.some((a) => isEqualByKeys(a, b)));

  return { onlyInA, onlyInB };
};

module.exports = checkChangeDetailDevice;
