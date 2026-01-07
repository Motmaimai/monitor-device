const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const DeviceInfringing = mongoose.model('DeviceInfringing');
const SoftwareCheck = mongoose.model('SoftwareCheck');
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

  return hasViolation;
};

const escapeRegExp = (text) => {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const installedAppsDevice = async (req, res) => {
  try {
    const [softwareChecks, device] = await Promise.all([
      SoftwareCheck.find({ removed: false, isCheck: true }),
      Model.findOne({
        _id: new ObjectID(req.params.id),
        removed: false,
      }),
    ]);

    const network = device.networkInterfaces.find((x) => {
      return x.default;
    });

    axios
      .get(`http://${network.ip4}:1234/installed-apps`)
      .then(async (response) => {
        const program = response.data.result;
        const softwareInfringement = await getViolationApps(
          req.params.id,
          network.ip4,
          program,
          softwareChecks
        );

        const updated = await Model.findOneAndUpdate(
          { _id: new ObjectID(req.params.id) },
          { $set: { program: program, softwareInfringement: softwareInfringement } },
          {
            new: true,
            upsert: true,
          }
        ).exec();
        const history = updated.toObject();
        delete history._id;
        delete history.created;
        delete history.updated;

        history.device = req.params.id;

        await new DeviceHistory(history).save();

        return res.status(200).json({
          success: true,
          result: response.data.result,
          message: 'Installed Apps device ',
        });
      })
      .catch((error) => {
        return res.status(500).json({
          success: false,
          result: null,
          message: error.message,
          error: error,
        });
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

module.exports = installedAppsDevice;
