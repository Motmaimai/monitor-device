const mongoose = require('mongoose');
const Model = mongoose.model('Device');

const create = async (req, res) => {
  try {
    let body = req.body;
    let result;
    // Creating a new document in the collection
    const id = body.info?.device;
    const serial = body.osInfo.serial;
    const network = body.networkInterfaces.find((x) => {
      return x.default;
    });
    const mac = network.mac;

    delete body.info.device;
    if (id) {
      let device = await Model.findOne({ _id: id, removed: false });
      if (!device) {
        result = await new Model(body).save();
      } else {
        result = await Model.findOneAndUpdate(
          { _id: device._id },
          { $set: body },
          {
            new: true,
          }
        ).exec();
      }
    } else {
      let device = await Model.findOne({
        'osInfo.serial': serial,
        'networkInterfaces.0.mac': mac,
        removed: false,
      });

      if (!device) {
        result = await new Model(body).save();
      } else {
        result = await Model.findOneAndUpdate(
          { _id: device._id },
          { $set: body },
          {
            new: true,
          }
        ).exec();
      }
    }

    // Returning successfull response
    return res.status(200).json({
      success: true,
      result: result,
      message: 'Device created successfully',
    });
  } catch (error) {
    // If error is thrown by Mongoose due to required validations
    if (error.name == 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
      });
    } else {
      // Server Error
      return res.status(500).json({
        success: false,
        result: null,
        message: error.message,
      });
    }
  }
};
module.exports = create;
