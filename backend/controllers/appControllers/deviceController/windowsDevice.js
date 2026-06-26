const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;

const windowsDevice = async (req, res) => {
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
    const result = await Device.aggregate([
      {
        $match: {
          removed: false,
          ...factoryFilter,
          ...partFilter,
        },
      },
      //  Join sang bảng factories
      {
        $lookup: {
          from: 'factories',
          localField: 'info.factory',
          foreignField: '_id', // nếu devices.factory === factories._id
          as: 'factoryInfo',
        },
      },
      { $unwind: { path: '$factoryInfo', preserveNullAndEmptyArrays: true } },
      //  Join sang bảng parts
      {
        $lookup: {
          from: 'parts',
          localField: 'info.part',
          foreignField: '_id', // nếu devices.part === parts._id
          as: 'partInfo',
        },
      },
      { $unwind: { path: '$partInfo', preserveNullAndEmptyArrays: true } },
      // Tách từng office trong mảng
      { $unwind: '$windowsKey' },
      // Lấy IP và hostname
      {
        $project: {
          version: '$windowsKey.softwarelicensingserviceversion',
          windowName: '$windowsKey.name',
          last5Key: '$windowsKey.partialproductkey',
          deviceId: '$_id',
          factory: '$factoryInfo.name',
          part: '$partInfo.name',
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
          hostname: '$osInfo.hostname',
          // Chuẩn đoán windows vi phạm
          diagnostic: {
            isSuspicious: {
              $and: [
                // Chỉ cảnh báo nếu là bản KMS
                { $regexMatch: { input: { $ifNull: ['$windowsKey.description', ''] }, regex: /VOLUME_KMSCLIENT/i } },
                {
                  $or: [
                    // 1. Cảnh báo nếu URL kích hoạt trỏ về địa chỉ local (thường là máy của trình crack)
                    { $regexMatch: { input: { $ifNull: ['$windowsKey.use_license_url', ''] }, regex: /127\.0\.0\.1|localhost|192\.168\.|10\./i } },
                    // 2. Cảnh báo nếu không có URL nào của Microsoft (dấu hiệu bypass)
                    { $not: { $regexMatch: { input: { $ifNull: ['$windowsKey.use_license_url', ''] }, regex: /microsoft\.com/i } } }
                  ]
                }
              ]
            },
            reason: {
              $concat: [
                " [KMS Server suspicious: ", 
                { $ifNull: ['$windowsKey.use_license_url', 'Unknown URL'] }, 
                "]"
              ]
            }
          }
        },
      },
      // Gom nhóm theo Windows
      {
        $group: {
          _id: {
            version: '$version',
            windowName: '$windowName',
          },
          count: { $sum: 1 },
          devices: {
            $push: {
              deviceId: '$deviceId',
              hostname: '$hostname',
              ip4: '$ip4',
              last5Key: '$last5Key',
              factory: '$factory',
              part: '$part',
              diagnostic: '$diagnostic'
            },
          },
        },
      },

      // Format output
      {
        $project: {
          _id: 0,
          version: '$_id.version',
          windowName: '$_id.windowName',
          count: 1,
          devices: 1,
        },
      },
    ]).exec();
    return res.status(200).json({
      success: true,
      result,
      message: 'Successfully found all documents ',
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

module.exports = windowsDevice;
