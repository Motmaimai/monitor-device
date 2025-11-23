const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;

const officeDevice = async (req, res) => {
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
      { $unwind: '$office' },
      // Lấy IP và hostname
      {
        $project: {
          productName: '$office.productName',
          last5Key: '$office.last5Key',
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
