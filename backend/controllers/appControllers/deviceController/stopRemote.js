const axios = require('axios');
const mongoose = require('mongoose');
const Device = mongoose.model('Device');

const stopRemoteDevice = async (req, res) => {
  try {
    const device = await Device.findOne({ _id: req.params.id, removed: false });
    if (!device) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thiết bị!' });
    }

    const network = device.networkInterfaces.find((x) => x.default);
    if (!network || !network.ip4) {
      return res.status(400).json({ success: false, message: 'Thiết bị chưa có IP mạng hợp lệ!' });
    }

    const agentPort = process.env.PORT_AGENT || 54321;
    const agentUrl = `http://${network.ip4}:${agentPort}/hook/stop-remote`;

    await axios.post(agentUrl, {}, { timeout: 5000 });

    return res.status(200).json({
      success: true,
      result: null,
      message: 'Đã gửi lệnh dừng Remote thành công!',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi tắt Remote: ' + error.message,
      error: error.toString(),
    });
  }
};

module.exports = stopRemoteDevice;