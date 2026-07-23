const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const inventoryDevice = async (req, res) => {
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
        { _id: req.params.id },
        {
          $set: {
            ...req.body,
          },
        },
        {
          new: true,
        }
      ).exec();
      
      return res.status(200).json({
        success: true,
        result: result,
        message: 'Device inventory updated successfully',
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

module.exports = inventoryDevice;