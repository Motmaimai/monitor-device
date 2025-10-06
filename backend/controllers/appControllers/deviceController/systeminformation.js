const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const systeminformationDevice = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({ _id: req.params.id, removed: false }).populate(
      'createdBy',
      'name'
    );
    
    const network = result.networkInterfaces.find((x) => {
      return x.default;
    });
    
    axios.get(`http://${network.ip4}:1234/systeminformation`)
      .then(response => {
        return res.status(200).json({
          success: true,
          result: response.data.result,
          message: 'Systeminformation device ',
        });
      })
      .catch(error => {
        return res.status(500).json({
          success: false,
          result: null,
          message: error.message,
          error: error,
        });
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

module.exports = systeminformationDevice;
