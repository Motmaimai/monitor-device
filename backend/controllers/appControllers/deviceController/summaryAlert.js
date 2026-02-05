const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryAlert = async (req, res) => {
  try {
    const result = await Model.aggregate([
      { $match: { removed: false } },
      {
        $project: {
          _id: '$_id',
          hostname: '$osInfo.hostname',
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
          ram: {
            $multiply: [{ $divide: ['$mem.used', '$mem.total'] }, 100],
          },
          cpu: { $round: ['$currentLoad.currentLoad', 0] },
        },
      },
      {
        $match: {
          $or: [{ cpu: { $gte: 60 } }, { ram: { $gte: 60 } }],
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      result: result,
      message: 'Dashboard summary alert retrieved successfully',
    });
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

module.exports = summaryAlert;
