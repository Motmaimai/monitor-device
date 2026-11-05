const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');
const ObjectID = require('mongodb').ObjectId;
const { DEVICE_FIELDS } = require('./list');

/** Admin USB read — like the generic read but populates the device with computer info. */
const read = async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || !ObjectID.isValid(id)) {
      return res.status(400).json({ success: false, result: null, message: 'Invalid id' });
    }
    const result = await UsbWhitelist.findOne({ _id: id, removed: false })
      .populate('device', DEVICE_FIELDS)
      .lean();
    if (!result) {
      return res.status(404).json({ success: false, result: null, message: 'No document found by this id: ' + id });
    }
    return res.status(200).json({ success: true, result, message: 'we found this document by this id: ' + id });
  } catch (error) {
    return res.status(500).json({ success: false, result: null, message: error.message, error });
  }
};

module.exports = read;
