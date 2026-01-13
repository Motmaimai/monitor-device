const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryTopInstallWindow = async (req, res) => {
  try {
    const resultsPromise = await Model.aggregate([
      { $match: { removed: false } },
      {
        $match: {
          windowsKey: { $exists: true },
          'windowsKey.softwarelicensingserviceversion': { $exists: true },
        },
      },
      {
        $group: {
          _id: '$windowsKey.softwarelicensingserviceversion',
          total: { $sum: 1 },
        },
      },
      {
        $sort: { total: -1 },
      },
      {
        $limit: 10,
      },
      {
        $project: {
          _id: 0,
          windowsVersion: '$_id',
          total: 1,
        },
      },
    ]);

    const countPromise = Model.countDocuments({ removed: false });
    const [result, count] = await Promise.all([resultsPromise, countPromise]);
    const report = { list: result, total: count };

    return res.status(200).json({
      success: true,
      result: report,
      message: 'Dashboard summary top install window',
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

module.exports = summaryTopInstallWindow;
