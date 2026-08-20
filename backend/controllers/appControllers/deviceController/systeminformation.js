const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const axios = require('axios');

const systeminformationDevice = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({ _id: req.params.id, removed: false }).populate();

    const network = result.networkInterfaces.find((x) => {
      return x.default;
    });

    const agentPort = process.env.PORT_AGENT || 54321;
    axios
      .get(`http://${network.ip4}:${agentPort}/systeminformation`)
      .then(async (response) => {
        const updated = await Model.findOneAndUpdate(
          { _id: req.params.id },
          { $set: response.data.result },
          {
            new: true,
            upsert: true,
          }
        ).exec();
        const history = updated.toObject();
        delete history._id;
        delete history.created;
        delete history.updated;

        history.device = req.params.id;

        await new DeviceHistory(history).save();

        return res.status(200).json({
          success: true,
          result: response.data.result,
          message: 'Systeminformation device ',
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
