const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const unblockTaskManager = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({ _id: req.params.id, removed: false });

    // If no results found, return document not found
    if (!result) {
      return res.status(404).json({
        success: true,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      const network = result.networkInterfaces.find((x) => {
        return x.default;
      });
      // Return success resposne
      const url = `http://${network.ip4}:54321/hook/unblock-task-manager`;
      axios
        .post(url)
        .then(async (response) => {
          await Model.findByIdAndUpdate(
            req.params.id,
            {
              $set: {
                'options.blockTaskManager': false,
              },
            },
            {
              new: true, // trả về document sau khi update
            }
          );
          return res.status(200).json({
            success: true,
            result: null,
            message: 'Unblock task manager device success : ' + req.params.id,
          });
        })
        .catch((error) => {
          return res.status(500).json({
            success: false,
            result: null,
            message: error.message,
            error: error,
          });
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

module.exports = unblockTaskManager;
