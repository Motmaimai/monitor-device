const ObjectID = require('mongodb').ObjectId;
const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const normalizeMac = (mac) => {
  return mac
    .toLowerCase()
    .replace(/[^a-f0-9]/g, '')
    .match(/.{1,2}/g)
    .join(':');
};

const paginatedList = async (req, res) => {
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
          let mac = normalizeMac(value.toLowerCase().trim());

          search.$and.push({
            networkInterfaces: {
              $elemMatch: {
                mac: { $regex: new RegExp(mac, 'i') },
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

  const page = req.query.page || 1;
  const limit = parseInt(req.query.items) || 10;
  const skip = page * limit - limit;

  try {
    //  Query the database for a list of all results
    // const resultsPromise = await Model.aggregate([
    //   { $match: search },

    //   { $sort: { created: -1 } },
    //   { $skip: skip },
    //   { $limit: limit },

    //   {
    //     $lookup: {
    //       from: 'devicehistories', // tên collection
    //       let: { deviceId: '$_id' },
    //       pipeline: [
    //         {
    //           $match: {
    //             $expr: { $eq: ['$device', '$$deviceId'] },
    //           },
    //         },
    //         { $sort: { created: -1 } },
    //         { $limit: 10 },
    //         {
    //           $project: {
    //             _id: 0,
    //             osSerial: '$osInfo.serial',
    //             created: 1,
    //           },
    //         },
    //       ],
    //       as: 'lastHistories',
    //     },
    //   },

    //   {
    //     $addFields: {
    //       osSerialSet: {
    //         $setUnion: ['$lastHistories.osSerial'],
    //       },
    //     },
    //   },

    //   {
    //     $addFields: {
    //       isWindowsReinstalled: {
    //         $gt: [{ $size: '$osSerialSet' }, 1],
    //       },
    //     },
    //   },

    //   {
    //     $project: {
    //       osSerialSet: 0,
    //     },
    //   },
    // ]);

    const resultsPromise = Model.find(search)
      .where('removed', false)
      .skip(skip)
      .limit(limit)
      .allowDiskUse(true)
      .sort({ created: 'desc' })
      .populate();

    // Counting the total documents
    const countPromise = Model.find(search).countDocuments({ removed: false });
    // Resolving both promises
    const [result, count] = await Promise.all([resultsPromise, countPromise]);
    // Calculating total pages
    const pages = Math.ceil(count / limit);

    // Getting Pagination Object
    const pagination = { page, pages, count };
    if (count > 0) {
      return res.status(200).json({
        success: true,
        result,
        pagination,
        message: 'Successfully found all documents',
      });
    } else {
      return res.status(203).json({
        success: true,
        result: [],
        pagination,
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

module.exports = paginatedList;
