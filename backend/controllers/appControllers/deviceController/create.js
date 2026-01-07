const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const DeviceInfringing = mongoose.model('DeviceInfringing');
const ObjectID = require('mongodb').ObjectId;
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

const getViolationApps = async (id, ip4, program, softwareChecks) => {
  let status = false;
  const installedApps = program.map((p) => p.DisplayName);
  const bannedApps = softwareChecks.map((s) => s.identify);

  const violation = installedApps.filter((app) =>
    bannedApps.some((ban) => app.toLowerCase().includes(ban.toLowerCase()))
  );

  if (id) {
    let keepIds = [];
    for (const app of violation) {
      const safeRegex = new RegExp(escapeRegExp(app.toLowerCase().trim()), 'i');
      const infringings = await DeviceInfringing.find({
        removed: false,
        device: new ObjectID(id),
        infringingSoftware: { $regex: safeRegex },
      });
      keepIds.push(...infringings.map((i) => i._id));
      if (infringings.length === 0) {
        await new DeviceInfringing({
          device: id,
          infringingSoftware: app,
        }).save();
        violationDevice(ip4, app);
        status = true;
      } else {
        for (const item of infringings) {
          if (!item.confirm) {
            violationDevice(ip4, app);
            status = true;
          }
        }
      }
    }
    await DeviceInfringing.updateMany(
      {
        device: new ObjectID(id),
        removed: false,
        _id: { $nin: keepIds },
      },
      {
        $set: {
          removed: true,
          updated: new Date(),
        },
      }
    );
  } else {
    if (violation.length > 0) {
      status = true;
    }
  }

  return status;
};

const escapeRegExp = (text) => {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const createW10 = async (req, res) => {
  try {
    const listCheck = await SoftwareCheck.find({ removed: false, isCheck: true });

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

    body.isOnline = true;

    if (id) {
      let device = await Model.findOne({ _id: id, removed: false });
      if (!device) {
        body.softwareInfringement = await getViolationApps(null, network.ip4, program, listCheck);
        result = await new Model(body).save();
      } else {
        body.softwareInfringement = await getViolationApps(
          device._id,
          network.ip4,
          program,
          listCheck
        );
        result = await Model.findOneAndUpdate(
          { _id: new ObjectID(device._id) },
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
        body.softwareInfringement = await getViolationApps(null, network.ip4, program, listCheck);
        result = await new Model(body).save();
      } else {
        body.softwareInfringement = await getViolationApps(
          device._id,
          network.ip4,
          program,
          listCheck
        );
        result = await Model.findOneAndUpdate(
          { _id: new ObjectID(device._id) },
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
