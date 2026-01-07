const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const DeviceInfringing = mongoose.model('DeviceInfringing');
const SoftwareCheck = mongoose.model('SoftwareCheck');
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
  return status;
};

const escapeRegExp = (text) => {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const installedAppsDevice = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({
      _id: new ObjectID(req.params.id),
      removed: false,
    }).populate();
    const listCheck = await SoftwareCheck.find({ removed: false, isCheck: true });

    const network = result.networkInterfaces.find((x) => {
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
          listCheck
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
