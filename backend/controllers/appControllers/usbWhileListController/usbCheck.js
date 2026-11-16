const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');

const usbCheck = async (req, res) =>  {
  try {
    const { 
      usbId,
      vendorId,
      productId,
      serialNumber,
      identityConfidence,
      name,
      manufacturerName,
      productName,
      deviceVersionMajor,
      deviceVersionMinor,
      deviceVersionSubminor,
      usbVersionMajor,
      usbVersionMinor,
      usbVersionSubminor,
      deviceClass,
      deviceSubclass,
      deviceProtocol,
      bus,
      address,
      speed
    } = req.body;
    
    const device = req.params.device; // ID của máy trạm từ URL

    if (!device || vendorId === undefined || productId === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Thiếu thông tin định danh (device, vendorId, productId).'
      });
    }

    // Sử dụng deviceId làm định danh chuẩn cho từng USB cắm vào máy này
    const currentDeviceId = usbId || `${vendorId}_${productId}_${serialNumber || 'UNKNOWN'}`;

    // Độ tin cậy định danh (strict): chỉ VERIFIED (có serial thật) mới được phép ở runtime.
    const confidence = ['VERIFIED', 'AMBIGUOUS', 'UNSUPPORTED'].includes(identityConfidence)
      ? identityConfidence
      : serialNumber
        ? 'VERIFIED'
        : 'AMBIGUOUS';

    // 1. Tìm xem chiếc USB này đã được đăng ký trên máy này chưa
    let usbDevice = await UsbWhitelist.findOne({ 
      device, 
      usbId: currentDeviceId, 
      removed: false 
    });

    // 2. Nếu USB chưa từng xuất hiện -> Tạo mới bản ghi với trạng thái 'pending'
    if (!usbDevice) {
      usbDevice = await UsbWhitelist.create({
        device,
        usbId: currentDeviceId,
        vendorId,
        productId,
        serialNumber: serialNumber || '',
        identityConfidence: confidence,
        name: name || `USB (${vendorId}:${productId})`,
        manufacturerName: manufacturerName || null,
        productName: productName || null,
        deviceVersionMajor: deviceVersionMajor ?? 0,
        deviceVersionMinor: deviceVersionMinor ?? 0,
        deviceVersionSubminor: deviceVersionSubminor ?? 0,
        usbVersionMajor: usbVersionMajor ?? 0,
        usbVersionMinor: usbVersionMinor ?? 0,
        usbVersionSubminor: usbVersionSubminor ?? 0,
        deviceClass: deviceClass ?? 0,
        deviceSubclass: deviceSubclass ?? 0,
        deviceProtocol: deviceProtocol ?? 0,
        bus: bus || '',
        address: address ?? 0,
        speed: speed || '',
        status: 'pending',
        isCheck: true,
        note: `Tự động ghi nhận USB mới cắm vào máy lúc ${new Date().toLocaleString()}`
      });

      return res.json({
        success: true,
        allowed: false,
        status: 'pending',
        message: 'Thiết bị USB mới đã được ghi nhận và đang chờ Admin phê duyệt.'
      });
    }

    // (Tùy chọn) Cập nhật lại thông tin mới nhất nếu thiết bị đã tồn tại
    await UsbWhitelist.updateOne(
      { _id: usbDevice._id },
      { 
        $set: {
          manufacturerName: manufacturerName || usbDevice.manufacturerName,
          productName: productName || usbDevice.productName,
          speed: speed || usbDevice.speed,
          identityConfidence: confidence,
        }
      }
    );

    // 3. Kiểm tra trạng thái phê duyệt của chiếc USB cụ thể này
    if (!usbDevice.isCheck || usbDevice.status !== 'approved') {
      return res.json({
        success: true,
        allowed: false,
        status: usbDevice.status,
        message: `Thiết bị USB này chưa được cấp phép (Trạng thái: ${usbDevice.status}).`
      });
    }

    // 3b. STRICT: dù đã 'approved', USB không có định danh chắc chắn (không serial thật) KHÔNG
    // được phép ở runtime — tránh việc approval áp dụng chung cho mọi chiếc cùng model.
    if (confidence !== 'VERIFIED') {
      return res.json({
        success: true,
        allowed: false,
        status: usbDevice.status,
        identityConfidence: confidence,
        message: 'USB không có định danh vật lý chắc chắn (thiếu serial) nên không thể cấp phép theo từng thiết bị.'
      });
    }

    // 4. Hợp lệ -> Cho phép sử dụng
    return res.json({
      success: true,
      allowed: true,
      status: 'approved',
      identityConfidence: confidence,
      message: 'Thiết bị hợp lệ.'
    });

  } catch (error) {
    console.error('[usbCheck Error]:', error.message);
    return res.status(500).json({
      success: false,
      message: 'Lỗi server nội bộ khi kiểm tra USB.',
      error: error.message
    });
  }
};

module.exports = usbCheck;