const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const checkInstalledApps = async (req, res) => {
  try {
    // Find document by id
    const device = await Model.findOne({ _id: req.params.id, removed: false });
    const result = device.program;
    // If no results found, return document not found
    if (!result) {
      return res.status(200).json({
        success: true,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      return res.status(200).json({
        success: true,
        result,
        message: 'Successfully found all documents : ' + req.params.id,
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

module.exports = checkInstalledApps;
