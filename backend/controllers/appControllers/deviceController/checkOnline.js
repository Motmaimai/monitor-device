const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const checkOnlineDevice = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({ _id: req.params.id, removed: false });

    // If no results found, return document not found
    if (!result) {
      return res.status(200).json({
        success: true,
        result: {
          active: false,
        },
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      const network = result.networkInterfaces.find((x) => {
        return x.default;
      });
      if (network?.ip4) {
        const agentPort = process.env.PORT_AGENT || 54321;
        axios
          .get(`http://${network.ip4}:${agentPort}/ping`, {
            timeout: 1000, // 1 giây
          })
          .then(async (response) => {
            return res.status(200).json({
              success: true,
              result: {
                active: true,
              },
              message: 'No document found by this id: ' + req.params.id,
            });
          })
          .catch((error) => {});
      } else {
        return res.status(200).json({
          success: true,
          result: {
            active: false,
          },
        });
      }
      // Return success resposne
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

module.exports = checkOnlineDevice;
