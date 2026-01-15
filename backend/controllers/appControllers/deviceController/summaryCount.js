const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const ObjectID = require('mongodb').ObjectId;

const summaryCount = async (req, res) => {
  try {
    let params = req.query;
    let search = { $and: [] };

    for (let param in params) {
      if (
        param != 'page' &&
        param != 'items' &&
        param != 'created' &&
        param != 'updated' &&
        param != 'device' &&
        param != 'factory' &&
        param != 'part' &&
        param != 'ip4' &&
        param != 'mac' &&
        param != 'isOnline' &&
        param != 'softwareInfringement' &&
        param != 'hostname' &&
        param != 'version'
      ) {
        let value = params[param];
        if (
          value != null &&
          value != undefined &&
          value != 'undefined' &&
          value != 'null' &&
          value != ''
        ) {
          search.$and.push({ [param]: { $regex: new RegExp(params[param], 'i') } });
        }
      } else {
        let value = params[param];
        if (
          value != null &&
          value != undefined &&
          value != 'undefined' &&
          value != 'null' &&
          value != ''
        ) {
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
          if (param == 'ip4') {
            search.$and.push({
              networkInterfaces: {
                $elemMatch: {
                  ip4: { $regex: new RegExp(value.trim(), 'i') },
                  default: true,
                },
              },
            });
          }
          if (param == 'mac') {
            search.$and.push({
              networkInterfaces: {
                $elemMatch: {
                  mac: { $regex: new RegExp(value.toLowerCase().trim(), 'i') },
                  default: true,
                },
              },
            });
          }
          if (param == 'hostname') {
            search.$and.push({
              'osInfo.hostname': { $regex: new RegExp(value.toLowerCase().trim(), 'i') },
            });
          }
          if (param == 'version') {
            search.$and.push({
              'info.version': value,
            });
          }
          if (param == 'softwareInfringement') {
            search.$and.push({
              softwareInfringement: value,
            });
          }
          if (param == 'isOnline') {
            search.$and.push({
              isOnline: value,
            });
          }
          if (param == 'device') {
            search.$and.push({
              device: new ObjectID(value),
            });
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
    }

    if (search.$and.length == 0) {
      search = {};
    }
    const countOnlinePromise = await Model.find(search).countDocuments({
      isOnline: true,
      removed: false,
    });

    const countInfringementPromise = await Model.find(search).countDocuments({
      softwareInfringement: true,
      removed: false,
    });

    const [countOnline, countInfringement] = await Promise.all([
      countOnlinePromise,
      countInfringementPromise,
    ]);

    return res.status(200).json({
      success: true,
      result: {
        online: countOnline,
        infringement: countInfringement,
      },
      message: 'No document found by this id: ' + req.params.id,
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

module.exports = summaryCount;
