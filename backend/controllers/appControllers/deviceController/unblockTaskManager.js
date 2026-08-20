const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const unblockTaskManager = async (req, res) => {
  try {
    const { id } = req.params;

    // Tìm thiết bị
    const device = await Model.findOne({ _id: id, removed: false });

    if (!device) {
      return res.status(404).json({
        success: false,
        result: null,
        message: `No document found by this id: ${id}`,
      });
    }

    // Tìm interface mạng mặc định
    const network = device.networkInterfaces?.find((x) => x.default);
    if (!network) {
      return res.status(400).json({
        success: false,
        message: 'No default network interface found for this device.',
      });
    }
    const agentPort = process.env.PORT_AGENT || 54321;
    // Gọi API sang thiết bị
    const url = `http://${network.ip4}:${agentPort}/hook/unblock-task-manager`;
    const response = await axios.post(url);

    // Kiểm tra phản hồi từ thiết bị
    if (!response || !response.data?.success) {
      return res.status(500).json({
        success: false,
        message: response?.data?.message || 'Failed to unblock task manager on device',
      });
    }

    // Cập nhật trạng thái trong database
    const updatedDevice = await Model.findByIdAndUpdate(
      id,
      { $set: { 'options.blockTaskManager': false } },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      result: updatedDevice,
      message: `Unblock task manager device success: ${id}`,
    });

  } catch (error) {
    console.error(`Error unblocking task manager for device ${req.params.id}:`, error.message);
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
    });
  }
};

module.exports = unblockTaskManager;