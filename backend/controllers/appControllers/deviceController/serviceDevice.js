const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;
const crypto = require('crypto');


function normalizeServiceName(name = '') {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s\-\_\.]/g, '') // bỏ ký tự lạ
    .replace(/\s+/g, ' ');
}

const serviceDevice = async (req, res) => {
  try {
    const { factory, part } = req.query;
    let factoryFilter = {};
    let partFilter = {};

    if (factory && ObjectID.isValid(factory)) {
      factoryFilter = { 'info.factory': new ObjectID(factory) };
    }

    if (part && ObjectID.isValid(part)) {
      partFilter = { 'info.part': new ObjectID(part) };
    }

    const pipeline = [
      {
        $match: {
          removed: false,
          ...factoryFilter,
          ...partFilter,
        },
      },
      // Join sang bảng factories
      {
        $lookup: {
          from: 'factories',
          localField: 'info.factory',
          foreignField: '_id',
          as: 'factoryInfo',
        },
      },
      { $unwind: { path: '$factoryInfo', preserveNullAndEmptyArrays: true } },
      
      // Join sang bảng parts
      {
        $lookup: {
          from: 'parts',
          localField: 'info.part',
          foreignField: '_id',
          as: 'partInfo',
        },
      },
      { $unwind: { path: '$partInfo', preserveNullAndEmptyArrays: true } },

      // Unwind mảng services của Device (giả định field trong schema là 'services')
      { $unwind: '$services' },
      {
        $project: {
          deviceId: '$_id',
          hostname: '$osInfo.hostname',
          username: '$info.username',
          ip4: {
            $let: {
              vars: {
                mainNet: {
                  $first: {
                    $filter: {
                      input: '$networkInterfaces',
                      as: 'ni',
                      cond: { $eq: ['$$ni.default', true] },
                    },
                  },
                },
              },
              in: {
                $ifNull: ['$$mainNet.ip4', null],
              },
            },
          },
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