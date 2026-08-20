const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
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

const includeApp = (rule, app) => {
  if (rule && app) if (rule.includes(app) || app.includes(rule)) return true;
  return false;
};

const getViolationApps = async (ip4, programs, softwareChecks) => {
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
          infringingSoftware: app.raw,
        });
        break;
      }
    }
  }

  // Lọc các phần mềm phát hiện trùng lặp để gọi thông báo không bị lặp
  const uniqueDetected = Array.from(new Set(detected.map(d => d.infringingSoftware)))
    .map(infringingSoftware => {
      return { infringingSoftware };
    });

  if (uniqueDetected.length > 0) {
    hasViolation = true;
    uniqueDetected.forEach((v) => {
      notifyViolation(ip4, v.infringingSoftware);
    });
  }

  return hasViolation;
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

    const agentPort = process.env.PORT_AGENT || 54321;
    axios
      .get(`http://${network.ip4}:${agentPort}/installed-apps`)
      .then(async (response) => {
        const program = response.data.result;
        const softwareInfringement = await getViolationApps(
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