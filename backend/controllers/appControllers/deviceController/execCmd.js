const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const execCmd = async (req, res) => {
  const { cmd } = req.body;
  try {
    // Find document by id
    const result = await Model.findOne({ _id: req.params.id, removed: false });

    // If no results found, return document not found
    if (!result) {
      return res.status(200).json({
        success: true,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      const network = result.networkInterfaces.find((x) => {
        return x.default;
      });
      // Return success resposne
      const agentPort = process.env.PORT_AGENT || 54321;
      const url = `http://${network.ip4}:${agentPort}/hook/exec-cmd`;
      axios
        .post(url, { cmd: cmd })
        .then(async (response) => {
          const data = response.data;
          return res.status(200).json({
            success: true,
            result: data.result,
            message: 'Block install device success : ' + req.params.id,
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

module.exports = execCmd;
