const ObjectID = require('mongodb').ObjectId;
const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const listAll = async (req, res) => {
  const sort = parseInt(req.query.sort) || 'desc';
  let params = req.query;
  let search = { $and: [] };
  try {
    for (let param in params) {
      if (param != 'created' && param != 'updated' && param != 'factory' && param != 'part') {
        search.$and.push({ [param]: { $regex: new RegExp(params[param], 'i') } });
      } else {
        let value = params[param];
        if (param == 'created') {
          if (Array.isArray(params[param])) {
            let dateBetween = params[param];
            const startDate = new Date(parseInt(dateBetween[0]));
            const endDate = new Date(parseInt(dateBetween[1]));
            search.$and.push({
              created: {
                $gte: startDate.toISOString(),
                $lte: endDate.toISOString(),
              },
            });
          }
        }
        if (param == 'updated') {
          if (Array.isArray(params[param])) {
            let dateBetween = params[param];

            const startDate = new Date(parseInt(dateBetween[0]));
            const endDate = new Date(parseInt(dateBetween[1]));
            search.$and.push({
              updated: {
                $gte: startDate.toISOString(),
                $lte: endDate.toISOString(),
              },
            });
          }
        }
        if (param == 'factory') {
          search.$and.push({
            'info.factory': new ObjectID(value),
          });
        }
        if (param == 'part') {
          search.$and.push({
            'info.part': new ObjectID(value),
          });
        }
      }
    }

    if (search.$and.length == 0) {
      search = {};
    }

    //  Query the database for a list of all results
    const result = await Model.where('removed', false)
      .find(search)
      .sort({ created: sort })
      .populate();

    if (result.length > 0) {
      return res.status(200).json({
        success: true,
        result,
        message: 'Successfully found all documents',
      });
    } else {
      return res.status(203).json({
        success: true,
        result: [],
        message: 'Collection is Empty',
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: [],
      message: error.message,
      error: error,
    });
  }
};

module.exports = listAll;
