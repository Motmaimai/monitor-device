const mongoose = require('mongoose');
const Device = mongoose.model('Device');

const summaryDeviceInfringing = async (req, res) => {
  try {
    const result = await Device.aggregate([
      // Lọc các thiết bị chưa bị xóa và có program
      { $match: { removed: false, program: { $exists: true, $ne: null } } },

      // Lookup sang softwarechecks để so sánh phần mềm vi phạm (WHERE LIKE)
      {
        $lookup: {
          from: 'softwarechecks',
          let: { devicePrograms: '$program' },
          pipeline: [
            {
              $match: {
                removed: false,
                isCheck: true,
                $expr: {
                  $anyElementTrue: {
                    $map: {
                      input: '$$devicePrograms',
                      as: 'prog',
                      in: {
                        $or: [
                          {
                            $and: [
                              { $ne: ['$identify', ''] },
                              {
                                $or: [
                                  { $regexMatch: { input: { $ifNull: ['$$prog.appIdentifier', ''] }, regex: '$identify', options: 'i' } },
                                  { $regexMatch: { input: { $ifNull: ['$$prog.appName', ''] }, regex: '$identify', options: 'i' } },
                                  { $regexMatch: { input: { $ifNull: ['$$prog.DisplayName', ''] }, regex: '$identify', options: 'i' } }
                                ]
                              }
                            ]
                          },
                          {
                            $gt: [
                              {
                                $size: {
                                  $filter: {
                                    input: { $ifNull: ['$keywords', []] },
                                    as: 'kw',
                                    cond: {
                                      $and: [
                                        { $ne: ['$$kw.tag', null] },
                                        { $ne: ['$$kw.tag', ''] },
                                        {
                                          $or: [
                                            { $regexMatch: { input: { $ifNull: ['$$prog.appIdentifier', ''] }, regex: '$$kw.tag', options: 'i' } },
                                            { $regexMatch: { input: { $ifNull: ['$$prog.appName', ''] }, regex: '$$kw.tag', options: 'i' } },
                                            { $regexMatch: { input: { $ifNull: ['$$prog.DisplayName', ''] }, regex: '$$kw.tag', options: 'i' } }
                                          ]
                                        }
                                      ]
                                    }
                                  }
                                }
                              },
                              0
                            ]
                          }
                        ]
                      }
                    }
                  }
                }
              }
            },
            {
              $project: {
                _id: 0,
                identify: 1,
                levelViolation: 1,
                note: 1,
                keywords: 1
              }
            }
          ],
          as: 'infringingSoftware'
        }
      },

      // Chỉ giữ lại thiết bị thực sự có phần mềm vi phạm
      {
        $match: {
          'infringingSoftware.0': { $exists: true }
        }
      },

      // Lookup sang bảng factories để lấy tên nhà máy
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

      // Format dữ liệu trả về
      {
        $project: {
          _id: 0,
          deviceId: '$_id',
          hostname: '$osInfo.hostname',
          username: '$info.username',
          factory: { $ifNull: ['$factoryInfo.name', null] },
          part: { $ifNull: ['$partInfo.name', null] },
          primaryMac: 1,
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
          infringingSoftware: 1,
        },
      },

      // Sắp xếp theo tổng số phần mềm vi phạm giảm dần
      {
        $addFields: {
          totalViolation: { $size: '$infringingSoftware' }
        }
      },
      { $sort: { totalViolation: -1 } },
    ]);

    if (!result || result.length === 0) {
      return res.status(200).json({
        success: true,
        result: [],
        message: 'No infringing devices found',
      });
    } else {
      return res.status(200).json({
        success: true,
        result,
        message: 'Successfully found all infringing devices',
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = summaryDeviceInfringing;