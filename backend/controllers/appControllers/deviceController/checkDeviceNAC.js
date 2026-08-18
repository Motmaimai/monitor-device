const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const checkDeviceNAC = async (req, res) => {
  try {
    const clientIp = req.query.ip || req.params.ip;

    if (!clientIp) {
      return res.status(400).json({
        success: false,
        authorized: false,
        message: 'IPv4 address is required for NAC verification.',
      });
    }

    // 🔍 Sử dụng $elemMatch để ép MongoDB check tường minh từng phần tử trong mảng networkInterfaces
    // Đồng thời dùng projection ($) để lấy ra đúng cái network interface khớp với IP đó
    const device = await Model.findOne(
      {
        removed: false,
        networkInterfaces: {
          $elemMatch: { ip4: clientIp }
        }
      },
      {
        'networkInterfaces.$': 1, // Chỉ lấy interface khớp IP để tối ưu data trả về
        hostname: 1,
        osInfo: 1,
        info: 1,
        primaryMac: 1,
        softwareInfringement: 1,
        options: 1
      }
    ).lean();

    // 1. Không tìm thấy thiết bị -> Từ chối mạng
    if (!device) {
      return res.status(200).json({
        success: true,
        authorized: false,
        reason: 'DEVICE_NOT_FOUND',
        message: 'Device with this IPv4 is not registered in the system.',
      });
    }

    // 2. Kiểm tra vi phạm phần mềm hoặc block thủ công
    const isSoftwareViolated = device.softwareInfringement === true;
    const isManuallyBlocked = device.options && device.options.blockNetwork === true;

    if (isSoftwareViolated || isManuallyBlocked) {
      return res.status(200).json({
        success: true,
        authorized: false,
        reason: isSoftwareViolated ? 'SOFTWARE_VIOLATION' : 'MANUAL_BLOCKED',
        deviceInfo: {
          id: device._id,
          hostname: device.osInfo?.hostname || device.hostname,
          username: device.info?.username,
          matchedInterface: device.networkInterfaces?.[0] || null, // Trả về thông tin card mạng khớp
        },
        options: device.options,
        message: 'Access denied due to policy violation or security block.',
      });
    }

    // 3. Cho phép thông mạng
    return res.status(200).json({
      success: true,
      authorized: true,
      reason: 'OK',
      deviceInfo: {
        id: device._id,
        hostname: device.osInfo?.hostname || device.hostname,
        username: device.info?.username,
        primaryMac: device.primaryMac,
        matchedInterface: device.networkInterfaces?.[0] || null, // Card mạng đang dùng để kết nối
      },
      options: device.options || {},
      message: 'Device is authorized to access the network.',
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      authorized: false,
      message: error.message,
      error: error,
    });
  }
};

module.exports = checkDeviceNAC;