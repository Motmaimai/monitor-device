const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryStatus = async (req, res) => {
  try {
    const result = await Model.aggregate([
      {
        $match: { removed: false },
      },
      {
        $group: {
          _id: null,

          online: {
            $sum: {
              $cond: [{ $eq: ['$isOnline', true] }, 1, 0],
            },
          },

          offline: {
            $sum: {
              $cond: [{ $eq: ['$isOnline', false] }, 1, 0],
            },
          },

          infringing: {
            $sum: {
              $cond: [{ $eq: ['$softwareInfringement', true] }, 1, 0],
            },
          },

          nonInfringing: {
            $sum: {
              $cond: [{ $eq: ['$softwareInfringement', false] }, 1, 0],
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          online: 1,
          offline: 1,
          infringing: 1,
          nonInfringing: 1,
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      result: result[0] || { online: 0, offline: 0, infringing: 0, nonInfringing: 0 },
      message: 'Dashboard summary report retrieved successfully',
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

module.exports = summaryStatus;
