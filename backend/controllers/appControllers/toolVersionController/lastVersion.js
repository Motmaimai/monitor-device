const mongoose = require('mongoose');

const Model = mongoose.model('ToolVersion');

const read = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({ removed: false }).sort({ createdBy: 'desc' });
    // If no results found, return document not found
    if (!result) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found',
      });
    } else {
      // Return success resposne
      return res.status(200).json({
        success: true,
        result,
        message: 'we found this document by this id: ' + result.id,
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

module.exports = read;
