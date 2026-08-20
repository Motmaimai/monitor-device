const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const axios = require('axios');

const unblockInstall = async (req, res) => {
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
    // Gọi API sang thiết bị (Thêm timeout để tránh bị treo request quá lâu)
    const url = `http://${network.ip4}:${agentPort}/hook/unblock-install`;
    const response = await axios.post(url, {}, { timeout: 5000 });

    // Kiểm tra phản hồi từ thiết bị (bắt chặt cả trường hợp data không success)
    if (!response || !response.data?.success) {
      return res.status(500).json({
        success: false,
        message: response?.data?.message || 'Failed to unblock install on device',
      });
    }

    // 🟢 CHỈ KHI GỌI THÀNH CÔNG THÍCH HỢP MỚI CẬP NHẬT DATABASE
    const updatedDevice = await Model.findByIdAndUpdate(
      id,
      { $set: { 'options.blockInstall': false } },
      { new: true }
    );

    return res.status(200).json({
      success: true,
      result: updatedDevice,
      message: `Unblock install device success: ${id}`,
    });

  } catch (error) {
    console.error(`Error unblocking install for device ${req.params.id}:`, error.message);
    
    // Đảm bảo khi có bất kỳ lỗi nào (kể cả timeout mạng), database tuyệt đối không bị cập nhật
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message || 'Internal server error',
    });
  }
};

module.exports = unblockInstall;