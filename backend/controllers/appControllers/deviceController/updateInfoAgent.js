const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const normalizeMac = (mac) => {
  return mac
    .toLowerCase()
    .replace(/[^a-f0-9]/g, '')
    .match(/.{1,2}/g)
    .join(':');
};

const updateInfoAgent = async (req, res) => {
  try {
    let mac = normalizeMac(req.params.mac.toLowerCase().trim());

    // Find document by id
    const result = await Model.findOne({
      networkInterfaces: {
        $elemMatch: {
          mac: { $regex: new RegExp(mac, 'i') },
          default: true,
        },
      },
      removed: false,
    });

    // If no results found, return document not found
    if (!result) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found by this mac: ' + req.params.mac,
      });
    } else {
      // Return success resposne
      return res.status(200).json({
        success: true,
        result: { info: result.info },
        message: 'we found this document by this mac: ' + req.params.mac,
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

module.exports = updateInfoAgent;
