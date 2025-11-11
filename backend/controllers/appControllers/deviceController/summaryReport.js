const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const summaryReport = async (req, res) => {
  try {
    const result = await Model.aggregate([
      { $match: { removed: false } },
      // group theo factory & part
      {
        $group: {
          _id: { factory: '$info.factory', part: '$info.part' },
          count: { $sum: 1 },
        },
      },

      // lookup tên factory
      {
        $lookup: {
          from: 'factories',
          localField: '_id.factory',
          foreignField: '_id',
          as: 'factory',
        },
      },
      { $unwind: '$factory' },

      // lookup tên part
      {
        $lookup: {
          from: 'parts',
          localField: '_id.part',
          foreignField: '_id',
          as: 'part',
        },
      },
      { $unwind: '$part' },

      // gom lại theo factory => child là part
      {
        $group: {
          _id: '$factory',
          count: { $sum: '$count' },
          child: {
            $push: {
              id: '$part._id',
              part: '$part.name',
              count: '$count',
            },
          },
        },
      },

      { $sort: { _id: -1 } },

      // format output
      {
        $project: {
          _id: 0,
          factory: '$_id.name',
          id: '$_id._id',
          count: 1,
          child: 1,
        },
      },
    ]);

    // If no results found, return document not found
    if (!result) {
      return res.status(200).json({
        success: true,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      return res.status(200).json({
        success: true,
        result,
        message: 'Successfully found all documents : ' + req.params.id,
      });
    }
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

module.exports = summaryReport;
