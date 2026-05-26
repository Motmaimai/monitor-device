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
      `http://${ip4}:54321/hook/violation`,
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

const normalizeName = (name = '') => {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, '') // bỏ (x64), (32bit)
    .replace(/[^\w\s]/g, ' ') // bỏ ký tự đặc biệt
    .replace(/\s+/g, ' ')
    .trim();
};

const isSameApp = (a, b) => includeApp(normalizeName(a), normalizeName(b));

const includeApp = (rule, app) => {
  if (rule && app) if (rule.includes(app) || app.includes(rule)) return true;
  return false;
};

const getViolationApps = async (deviceId, ip4, programs, softwareChecks) => {
  let hasViolation = false;
  const installedApps = programs.map((p) => ({
    raw: p.DisplayName || '',
    name: normalizeName(p.DisplayName || ''),
  }));

  const rules = softwareChecks.map((s) => ({
    id: s._id,
    name: normalizeName(s.identify),
    keywords: s.keywords.map((k) => normalizeName(k.tag)),
  }));

  // Detect violations (in-memory)
  const detected = [];

  for (const app of installedApps) {
    for (const rule of rules) {
      if (
        rule.keywords.some((k) => includeApp(k.tag, app.name)) ||
        includeApp(rule.name, app.name)
      ) {
        detected.push({
          device: deviceId,
          infringingSoftware: app.raw,
        });
        break;
      }
    }
  }
  const keepIds = [];
  let existing = [];
  const detectedRegexes = detected.map((v) => new RegExp(escapeRegExp(v.infringingSoftware), 'i'));
  // Load existing violations once
  if (detectedRegexes.length > 0) {
    existing = await DeviceInfringing.find({
      device: deviceId,
      removed: false,
      $or: detectedRegexes.map((r) => ({
        infringingSoftware: { $regex: r },
      })),
    });
  }

  const toInsert = detected.filter((d) => {
    return !existing.some((e) => isSameApp(e.infringingSoftware, d.infringingSoftware));
  });

  keepIds.push(...existing.map((i) => i._id));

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

  if (toInsert.length > 0) {
    await DeviceInfringing.insertMany(toInsert);
    hasViolation = true;

    toInsert.forEach((v) => {
      notifyViolation(ip4, v.infringingSoftware);
    });
  }

  if (existing.length > 0) {
    for (const item of existing) {
      if (!item.confirm) {
        notifyViolation(ip4, item.infringingSoftware);
        hasViolation = true;
      }
    }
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
      .get(`http://${network.ip4}:54321/installed-apps`)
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
