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

  const allowListRegex = violation.map((name) => new RegExp(`^${name}$`, 'i'));

  await DeviceInfringing.updateMany(
    {
      removed: false,
      $nor: allowListRegex.map((r) => ({
        infringingSoftware: r,
      })),
    },
    {
      $set: { removed: true },
    }
  );

  violation.forEach(async (app) => {
    const infringing = await DeviceInfringing.findOne({
      removed: false,
      device: new ObjectID(id),
      infringingSoftware: { $regex: new RegExp(app.trim(), 'i') },
    });

    if (!infringing) {
      await new DeviceInfringing({
        device: id,
        infringingSoftware: app,
      }).save();
      violationDevice(ip4, app);
      status = true;
    } else {
      if (!infringing.confirm) {
        violationDevice(ip4, app);
        status = true;
      }
    }
  });

  return status;
};

const installedAppsDevice = async (req, res) => {
  try {
    // Find document by id
    const result = await Model.findOne({ _id: req.params.id, removed: false }).populate();
    const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });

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
          { _id: req.params.id },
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
