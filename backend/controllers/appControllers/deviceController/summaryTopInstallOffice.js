const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryTopInstallOffice = async (req, res) => {
  try {
    const resultsPromise = Model.aggregate([
      { $match: { removed: false } },
      {
        // Chỉ lấy các máy có office
        $match: {
          office: { $exists: true, $ne: [] },
        },
      },
      {
        // Tách từng office trong mảng
        $unwind: '$office',
      },
      {
        $lookup: {
          from: 'factories', // Tên collection của Factory trong MongoDB (thường là chữ thường số nhiều)
          localField: 'info.factory',
          foreignField: '_id',
          as: 'factoryInfo'
        }
      },
      { $unwind: { path: '$factoryInfo', preserveNullAndEmptyArrays: true } },

      // Lookup sang bảng parts để lấy tên bộ phận
      {
        $lookup: {
          from: 'parts', // Tên collection của Part trong MongoDB
          localField: 'info.part',
          foreignField: '_id',
          as: 'partInfo'
        }
      },
      { $unwind: { path: '$partInfo', preserveNullAndEmptyArrays: true } },
      {
        // Group theo tên Office, đồng thời gom danh sách các device chứa office này.
        // $addToSet + $size: a device listing the same product twice still counts once.
        $group: {
          _id: '$office.productName',
          devices: {
            $addToSet: {
              deviceId: '$_id',
              hostname: '$osInfo.hostname',
              username: '$info.username',
              factory: { $ifNull: ['$factoryInfo.name', null] },
              part: { $ifNull: ['$partInfo.name', null] },
              primaryMac: '$primaryMac',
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
              productName: '$office.productName',
              last5Key: '$office.last5Key',
            },
          },
        },
      },
      { $addFields: { total: { $size: '$devices' } } },
      {
        $sort: { total: -1 },
      },
      {
        $limit: 10,
      },
      {
        $project: {
          _id: 0,
          officeName: '$_id',
          total: 1,
          devices: 1, 
        },
      },
    ]);

    const countPromise = Model.countDocuments({ removed: false });
    const [result, count] = await Promise.all([resultsPromise, countPromise]);
    const report = { list: result, total: count };

    return res.status(200).json({
      success: true,
      result: report,
      message: 'Dashboard summary top install office with devices list',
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

module.exports = summaryTopInstallOffice;