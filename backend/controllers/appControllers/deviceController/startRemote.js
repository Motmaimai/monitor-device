const axios = require('axios');
const mongoose = require('mongoose');
const Device = mongoose.model('Device');

const startRemoteDevice = async (req, res) => {
  try {
    const device = await Device.findOne({ _id: req.params.id, removed: false });
    if (!device) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy thiết bị!' });
    }

    const network = device.networkInterfaces.find((x) => x.default);
    if (!network || !network.ip4) {
      return res.status(400).json({ success: false, message: 'Thiết bị chưa có IP mạng hợp lệ để kết nối!' });
    }

    const agentPort = process.env.PORT_AGENT || 54321;
    const agentUrl = `http://${network.ip4}:${agentPort}/hook/start-remote`;

    const agentResponse = await axios.post(agentUrl, {}, { timeout: 5000 });

    return res.status(200).json({
      success: true,
      result: agentResponse.data.result,
      message: 'Đã gửi lệnh bật Remote thành công xuống máy trạm!',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Không thể kết nối đến Agent của máy trạm: ' + error.message,
      error: error.toString(),
    });
  }
};

module.exports = startRemoteDevice;