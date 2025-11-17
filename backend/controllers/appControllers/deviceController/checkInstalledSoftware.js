const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');

const checkInstalledSoftware = async (req, res) => {
  try {
    // 1. Lấy danh sách phần mềm cần kiểm tra
    const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });
    const identifyList = listCheck.map((item) => item.identify);
    // 2. Truy vấn danh sách device có chứa phần mềm trong identifyList
    const devices = await Device.aggregate([
      { $match: { removed: false } },

      // Nổ mảng program
      { $unwind: '$program' },

      // Kiểm tra appName hoặc DisplayName nằm trong identifyList
      {
        $match: {
          $or: [
            { 'program.appName': { $in: identifyList } },
            { 'program.DisplayName': { $in: identifyList } },
          ],
        },
      },
      // Lấy ip4 & mac của card default
      {
        $addFields: {
          defaultNetwork: {
            $first: {
              $filter: {
                input: '$networkInterfaces',
                as: 'net',
                cond: { $eq: ['$$net.default', true] },
              },
            },
          },
        },
      },
      // Gom theo thiết bị
      {
        $group: {
          _id: '$_id',
          info: { $first: '$info' },
          ip4: { $first: '$defaultNetwork.ip4' },
          mac: { $first: '$defaultNetwork.mac' },
          programs: { $push: '$program' },
        },
      },
    ]);

    return res.status(200).json({
      success: true,
      result: devices,
      message: 'Successfully found all documents : ' + req.params.id,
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

module.exports = checkInstalledSoftware;
