const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const unblockUSB = async (req, res) => {
  try {
    const { id } = req.params;
    const device = await Model.findOne({ _id: id, removed: false });

    if (!device) {
      return res.status(404).json({
        success: false,
        result: null,
        message: `No document found by this id: ${id}`,
      });
    }

    const network = device.networkInterfaces?.find((x) => x.default);
    if (!network) {
      return res.status(400).json({ success: false, message: 'No network interface' });
    }
    const agentPort = process.env.PORT_AGENT || 54321;
    const url = `http://${network.ip4}:${agentPort}/hook/unblock-usbstor`;
    const response = await axios.post(url);

    if (!response || !response.data?.success) {
      return res.status(500).json({ success: false, message: response?.data?.message || 'Failed to unblock USB on device' });
    }

    const updatedDevice = await Model.findByIdAndUpdate(id, { $set: { 'options.blockUsb': false } }, { new: true });

    return res.status(200).json({
      success: true,
      result: updatedDevice,
      message: `Unblock usbstor device success: ${id}`,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = unblockUSB;