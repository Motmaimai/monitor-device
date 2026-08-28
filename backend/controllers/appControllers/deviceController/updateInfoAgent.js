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

    const result = await Model.findOne({
      primaryMac: { $regex: new RegExp(mac, 'i') },
      removed: false,
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found by this mac: ' + req.params.mac,
      });
    } else {
      return res.status(200).json({
        success: true,
        result: { info: result.info, options: result.options },
        message: 'we found this document by this mac: ' + req.params.mac,
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = updateInfoAgent;
