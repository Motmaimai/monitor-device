const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const DeviceInfringing = mongoose.model('DeviceInfringing');
const DeviceHistory = mongoose.model('DeviceHistory');
const ObjectID = require('mongodb').ObjectId;
const axios = require('axios');

const DEFAULT_TIMEOUT = 2000;

const notifyViolation = (ip4, software) => {
  axios
    .post(
      `http://${ip4}:1234/hook/violation`,
      { message: software },
      {
        timeout: DEFAULT_TIMEOUT,
        validateStatus: () => true,
      }
    )
    .catch(() => {
      console.error('[CRON] Violation hook failed');
    });
};

const getViolationApps = async (deviceId, ip4, program, softwareChecks) => {
  let hasViolation = false;
  const installedApps = program.map((p) => p.DisplayName);
  const bannedApps = softwareChecks.map((s) => s.identify);

  const violation = installedApps.filter((app) =>
    bannedApps.some((ban) => app.toLowerCase().includes(ban.toLowerCase()))
  );

  if (deviceId) {
    const keepIds = [];

    for (const app of violation) {
      const safeRegex = new RegExp(escapeRegExp(app.toLowerCase().trim()), 'i');

      const existing = await DeviceInfringing.find({
        removed: false,
        device: new ObjectID(deviceId),
        infringingSoftware: { $regex: safeRegex },
      });

      keepIds.push(...existing.map((i) => i._id));

      if (existing.length === 0) {
        await new DeviceInfringing({
          device: deviceId,
          infringingSoftware: app,
        }).save();
        notifyViolation(ip4, app);
        hasViolation = true;
      } else {
        for (const item of existing) {
          if (!item.confirm) {
            notifyViolation(ip4, app);
            hasViolation = true;
          }
        }
      }
    }

    if (keepIds.length > 0) {
      await DeviceInfringing.updateMany(
        {
          device: new ObjectID(deviceId),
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
    }
  } else {
    if (violation.length > 0) {
      hasViolation = true;
    }
  }

  return hasViolation;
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
      let device = await Model.findOne({ _id: new ObjectID(id), removed: false });
      if (!device) {
        body.softwareInfringement = await getViolationApps(null, network.ip4, program, listCheck);
        result = await new Model(body).save();
        await DeviceHistory.create({
          ...body,
          device: result._id,
        });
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
        await DeviceHistory.create({
          ...body,
          device: result._id,
        });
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
        await DeviceHistory.create({
          ...body,
          device: result._id,
        });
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
        await DeviceHistory.create({
          ...body,
          device: result._id,
        });
      }
    }

    // Returning Success Full Response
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
