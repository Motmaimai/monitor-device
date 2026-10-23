const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const { onlineExpr } = require('@/utils/deviceStatus');

const summaryStatus = async (req, res) => {
  try {
    const result = await Model.aggregate([
      {
        $match: { removed: false },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          online: {
            $sum: { $cond: [onlineExpr(), 1, 0] },
          },
        },
      },
      {
        // Offline is everything that is not online, so online + offline always equals total
        // (devices with isOnline unset used to fall into neither bucket).
        $project: {
          _id: 0,
          total: 1,
          online: 1,
          offline: { $subtract: ['$total', '$online'] },
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      result: result[0] || { total: 0, online: 0, offline: 0 },
      message: 'Dashboard summary report retrieved successfully',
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

module.exports = summaryStatus;
