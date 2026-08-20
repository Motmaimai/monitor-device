const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const blockInstall = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Tìm thiết bị
    const device = await Model.findOne({ _id: id, removed: false });

    if (!device) {
      return res.status(404).json({
        success: false, // Sửa thành false vì đây là lỗi logic (not found)
        result: null,
        message: `No document found by this id: ${id}`,
      });
    }

    // Kiểm tra network
    const network = device.networkInterfaces?.find((x) => x.default);
    if (!network) {
      return res.status(400).json({
        success: false,
        message: 'No default network interface found for this device.',
      });
    }
    const agentPort = process.env.PORT_AGENT || 54321;
    // Gọi API sang thiết bị
    const url = `http://${network.ip4}:${agentPort}/hook/block-install`;
    const response = await axios.post(url);
    
    // Kiểm tra phản hồi từ thiết bị
    if (!response || !response.data?.success) {
      return res.status(500).json({
        success: false,
        message: response?.data?.message || 'Failed to block install on device',
      });
    }

    // Cập nhật database
    const updatedDevice = await Model.findByIdAndUpdate(
      id,
      { $set: { 'options.blockInstall': true } },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      result: updatedDevice,
      message: `Block install device success: ${id}`,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = blockInstall;