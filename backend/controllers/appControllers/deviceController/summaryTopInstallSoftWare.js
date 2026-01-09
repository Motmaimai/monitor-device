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
      {
        $group: {
          _id: '$program.DisplayName',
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

    const countPromise = Model.find({ removed: false }).countDocuments({ removed: false });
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
      error: error,
    });
  }
};

module.exports = summaryTopInstallSoftWare;
