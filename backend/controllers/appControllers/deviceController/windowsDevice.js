const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const { baseStages } = require('./inventoryPipeline');

const windowsDevice = async (req, res) => {
  try {
    const result = await Device.aggregate([
      ...baseStages('windowsKey', req.query),
      // Tách từng windowsKey trong mảng
      { $unwind: '$windowsKey' },
      {
        $project: {
          version: '$windowsKey.softwarelicensingserviceversion',
          windowName: '$windowsKey.name',
          last5Key: '$windowsKey.partialproductkey',
          deviceId: '$_id',
          factory: '$factoryInfo.name',
          part: '$partInfo.name',
          ip4: '$ip4',
          hostname: '$hostname',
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
