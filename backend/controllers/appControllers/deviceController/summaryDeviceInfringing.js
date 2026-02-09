const mongoose = require('mongoose');
const Model = mongoose.model('DeviceInfringing');

const summaryDeviceInfringing = async (req, res) => {
  try {
    const result = await Model.aggregate([
      { $match: { removed: false } },

      // Join sang bảng devices
      {
        $lookup: {
          from: 'devices',
          localField: 'device',
          foreignField: '_id',
          as: 'deviceInfo',
        },
      },

      { $unwind: '$deviceInfo' },

      // Tổng hợp theo thiết bị
      {
        $group: {
          _id: '$device',
          device: { $first: '$deviceInfo' },
          infringingSoftware: { $addToSet: '$infringingSoftware' },
        },
      },

      // Format output
      {
        $project: {
          _id: 0,
          deviceId: '$_id',
          hostname: '$device.osInfo.hostname',
          ip4: {
            $let: {
              vars: {
                mainNet: {
                  $first: {
                    $filter: {
                      input: '$device.networkInterfaces',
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
          infringingSoftware: 1,
        },
      },

      { $sort: { totalViolation: -1 } },
    ]);

    // If no results found, return document not found
    if (!result) {
      return res.status(200).json({
        success: true,
        result: null,
        message: 'No document found by this query',
      });
    } else {
      return res.status(200).json({
        success: true,
        result,
        message: 'Successfully found all documents ',
      });
    }
  } catch (error) {
    // Server Error
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = summaryDeviceInfringing;
