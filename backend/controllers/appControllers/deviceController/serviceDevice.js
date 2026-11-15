const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const crypto = require('crypto');
const { baseStages } = require('./inventoryPipeline');


function normalizeServiceName(name = '') {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s\-\_\.]/g, '') // bỏ ký tự lạ
    .replace(/\s+/g, ' ');
}

const serviceDevice = async (req, res) => {
  try {
    const pipeline = [
      ...baseStages('services', req.query),
      { $unwind: '$services' },
      {
        $project: {
          deviceId: '$_id',
          hostname: '$hostname',
          username: '$username',
          ip4: '$ip4',
          factoryId: '$factoryInfo._id',
          factory: '$factoryInfo.name',
          part: '$partInfo.name',
          partId: '$partInfo._id',
          serviceName: { $ifNull: ['$services.name', '$services.displayName'] },
          serviceStatus: '$services.status',
          servicePath: '$services.path',
        },
      },
    ];

    const rawServices = await Model.aggregate(pipeline).exec();

    // Bước 2: Lọc các service hệ thống hoặc không cần thiết (nếu có)
    const filteredServices = rawServices.filter((srv) => {
      const name = srv.serviceName?.toLowerCase() || '';
      // Có thể thêm điều kiện lọc ignore nếu cần giống softwareDevice
      return name.length > 0;
    });

    // Bước 3: Xử lý gom nhóm trùng lặp trong Node.js (tương tự uniqueApps)
    const uniqueServices = new Map();

    for (const item of filteredServices) {
      const rawName = item.serviceName || '';
      const canonicalName = normalizeServiceName(rawName);
      
      const hash_key = crypto
        .createHash('sha256')
        .update(canonicalName + rawName)
        .digest('hex');
        
      if (!hash_key) continue;

      if (!uniqueServices.has(hash_key)) {
        uniqueServices.set(hash_key, {
          name: canonicalName,
          rawName: item.serviceName,
          devices: new Map(), // Tránh trùng thiết bị cho cùng 1 service
        });
      }

      const entry = uniqueServices.get(hash_key);
      if (item.deviceId) {
        entry.devices.set(String(item.deviceId), {
          deviceId: String(item.deviceId),
          factoryId: String(item.factoryId),
          partId: String(item.partId),
          hostname: item.hostname,
          username: item.username,
          ip4: item.ip4,
          factory: item.factory,
          part: item.part,
          status: item.serviceStatus,
          path: item.servicePath,
        });
      }
    }

    // Chuyển Map -> Array và tính toán count
    const result = Array.from(uniqueServices.values()).map((srv) => {
      return {
        name: srv.name,
        rawName: srv.rawName,
        devices: Array.from(srv.devices.values()),
        count: srv.devices.size,
      };
    });

    return res.status(200).json({
      success: true,
      result,
      message: 'Successfully found all services devices',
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

module.exports = serviceDevice;