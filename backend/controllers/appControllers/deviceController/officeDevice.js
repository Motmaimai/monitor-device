const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const { baseStages } = require('./inventoryPipeline');

const officeDevice = async (req, res) => {
  try {
    const result = await Device.aggregate([
      ...baseStages('office', req.query),
      // Tách từng office trong mảng
      { $unwind: '$office' },
      {
        $project: {
          productName: '$office.productName',
          last5Key: '$office.last5Key',
          deviceId: '$_id',
          factory: '$factoryInfo.name',
          part: '$partInfo.name',
          ip4: '$ip4',
          hostname: '$hostname',
        },
      },

      // Gom nhóm theo Office
      {
        $group: {
          _id: {
            productName: '$productName',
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
            },
          },
        },
      },

      // Format output
      {
        $project: {
          _id: 0,
          productName: '$_id.productName',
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

module.exports = officeDevice;
