const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const axios = require('axios');

const violationDevice = (ip4, software) => {
  const url = `http://${ip4}:1234/hook/violation`;
  axios
    .post(url, { message: software })
    .then((response) => {
      console.log('Checking');
    })
    .catch((error) => {});
};

const getViolationApps = (program, softwareChecks) => {
  const installedApps = program.map((p) => p.DisplayName);
  const bannedApps = softwareChecks.map((s) => s.identify);
  return installedApps.filter((app) =>
    bannedApps.some((ban) => app.toLowerCase().includes(ban.toLowerCase()))
  );
};

const createW10 = async (req, res) => {
  try {
    const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });

    let body = req.body;
    let result;
    // Creating a new document in the collection
    const id = body.info?.device;
    delete body.info.device;
    const serial = body.osInfo?.serial;
    const network = body.networkInterfaces.find((x) => {
      return x.default;
    });
    const mac = network.mac;
    const program = body.program;
    const violatedSoftwares = getViolationApps(program, listCheck);

    body.softwareInfringement = false;

    if (violatedSoftwares.length > 0) {
      violatedSoftwares.forEach((element) => {
        violationDevice(network.ip4, element);
      });
      body.softwareInfringement = true;
    }
    body.isOnline = true;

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
        networkInterfaces: {
          $elemMatch: {
            mac: mac,
            default: true,
          },
        },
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

const create = async (req, res) => {
  createW10(req, res);
};

module.exports = create;
