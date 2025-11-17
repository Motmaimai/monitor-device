const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryCount = async (req, res) => {
  try {
    const countOnline = await Model.countDocuments({
      isOnline: true,
      removed: false,
    });

    const countInfringement = await Model.countDocuments({
      softwareInfringement: true,
      removed: false,
    });
    return res.status(200).json({
      success: true,
      result: {
        online: countOnline,
        infringement: countInfringement,
      },
      message: 'No document found by this id: ' + req.params.id,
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

module.exports = summaryCount;
