const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryTopInstallSoftWare = async (req, res) => {
  try {
    const resultsPromise = await Model.aggregate([
      { $match: { removed: false } },
      { $unwind: '$program' },
      {
        $match: {
          'program.DisplayName': {
            $not: {
              $regex: /(microsoft|windows|runtime|driver|update|defender)/i,
            },
          },
        },
      },
      // One device can list the same program twice (32- and 64-bit uninstall keys), so count
      // devices, not entries; total is then comparable with the fleet size.
      {
        $group: {
          _id: { name: '$program.DisplayName', device: '$_id' },
        },
      },
      {
        $group: {
          _id: '$_id.name',
          total: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          name: '$_id',
          total: 1,
        },
      },
      { $sort: { total: -1 } },
      { $limit: 10 },
    ]);

    const countPromise = Model.countDocuments({ removed: false });
    const [result, count] = await Promise.all([resultsPromise, countPromise]);
    const report = { list: result, total: count };

    return res.status(200).json({
      success: true,
      result: report,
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

module.exports = summaryTopInstallSoftWare;
