const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const { onlineFilter, USAGE_ALERT_PERCENT } = require('@/utils/deviceStatus');

// CPU/RAM are the last values the agent uploaded. Only online devices are considered: an offline
// device's last reading says nothing about its current load.
const summaryAlert = async (req, res) => {
  try {
    const result = await Model.aggregate([
      { $match: { removed: false, ...onlineFilter() } },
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
          lastSeen: 1,
          // $divide by 0 aborts the whole aggregation, so a missing/zero total yields null.
          ram: {
            $cond: [
              { $gt: [{ $ifNull: ['$mem.total', 0] }, 0] },
              { $round: [{ $multiply: [{ $divide: ['$mem.used', '$mem.total'] }, 100] }, 0] },
              null,
            ],
          },
          cpu: { $round: ['$currentLoad.currentLoad', 0] },
        },
      },
      {
        $match: {
          $or: [{ cpu: { $gte: USAGE_ALERT_PERCENT } }, { ram: { $gte: USAGE_ALERT_PERCENT } }],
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
    });
  }
};

module.exports = summaryAlert;
