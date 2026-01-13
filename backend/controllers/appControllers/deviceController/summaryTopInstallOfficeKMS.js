const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryTopInstallOfficeKMS = async (req, res) => {
  try {
    const resultsPromise = await Model.aggregate([
      { $match: { removed: false } },
      {
        // Chỉ lấy các máy có office
        $match: {
          office: { $exists: true, $ne: [] },
          'office.productName': { $regex: /KMS/i },
        },
      },
      {
        // Tách từng office trong mảng
        $unwind: '$office',
      },
      {
        // Group theo tên Office
        $group: {
          _id: '$office.productName',
          total: { $sum: 1 },
        },
      },
      {
        // Sắp xếp giảm dần
        $sort: { total: -1 },
      },
      {
        // Lấy top 10
        $limit: 10,
      },
      {
        // Format output
        $project: {
          _id: 0,
          officeName: '$_id',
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
      message: 'Dashboard summary top install office',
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

module.exports = summaryTopInstallOfficeKMS;
