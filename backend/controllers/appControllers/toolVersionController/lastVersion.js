const mongoose = require('mongoose');

const Model = mongoose.model('ToolVersion');

const read = async (req, res) => {
  const sort = parseInt(req.query.sort) || 'desc';
  let params = req.query;
  let search = { $and: [] };
  try {
    for (let param in params) {
      if (param != 'updated') {
        search.$and.push({ [param]: { $regex: new RegExp(params[param], 'i') } });
      } else {
        let value = params[param];
      }
    }

    if (search.$and.length == 0) {
      search = {};
    }
    // Find document by id
    const result = await Model.where('removed', false).findOne(search).sort({ created: sort });
    // If no results found, return document not found
    if (!result) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found',
      });
    } else {
      // Return success resposne
      return res.status(200).json({
        success: true,
        result,
        message: 'we found this document by this id: ' + result.id,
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

module.exports = read;
