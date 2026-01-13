const mongoose = require('mongoose');
const axios = require('axios');
const { ObjectId } = require('mongodb');

const Device = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const DeviceInfringing = mongoose.model('DeviceInfringing');
const DeviceHistory = mongoose.model('DeviceHistory');

const DEFAULT_TIMEOUT = 2000;

/* -------------------- Utils -------------------- */

const escapeRegExp = (text = '') => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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

/* -------------------- Violation Check -------------------- */

const getViolationApps = async (deviceId, ip4, program, softwareChecks) => {
  let hasViolation = false;

  const installedApps = program.map((p) => p.DisplayName);
  const bannedApps = softwareChecks.map((s) => s.identify);

  const violations = installedApps.filter((app) =>
    bannedApps.some((ban) => app.toLowerCase().includes(ban.toLowerCase()))
  );

  if (!deviceId) {
    return violations.length > 0;
  }

  const keepIds = [];

  for (const app of violations) {
    const safeRegex = new RegExp(escapeRegExp(app.toLowerCase().trim()), 'i');

    const existing = await DeviceInfringing.find({
      device: new ObjectId(deviceId),
      removed: false,
      infringingSoftware: { $regex: safeRegex },
    });

    keepIds.push(...existing.map((i) => i._id));

    if (existing.length === 0) {
      await DeviceInfringing.create({
        device: deviceId,
        infringingSoftware: app,
      });
      notifyViolation(ip4, app);
      hasViolation = true;
    } else {
      existing.forEach((item) => {
        if (!item.confirm) {
          notifyViolation(ip4, app);
          hasViolation = true;
        }
      });
    }
  }

  if (keepIds.length) {
    await DeviceInfringing.updateMany(
      {
        device: new ObjectId(deviceId),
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

/* -------------------- Save Device + History -------------------- */

const saveDeviceAndHistory = async (query, body) => {
  try {
    const device = await Device.findOneAndUpdate(
      query,
      {
        $set: body,
        $setOnInsert: {
          created: new Date(),
        },
      },
      {
        upsert: true,
        new: true,
      }
    );

    await DeviceHistory.create({
      ...body,
      device: device._id,
    });

    return device;
  } catch (error) {
    // Nếu trúng unique index (2 request song song)
    if (error.code === 11000) {
      return Device.findOne(query);
    }
    throw error;
  }
};

/* -------------------- Main Handler -------------------- */

const createW10 = async (req, res) => {
  try {
    const softwareChecks = await SoftwareCheck.find({
      removed: false,
      isCheck: true,
    });

    const body = { ...req.body, isOnline: true };

    const deviceId = body.info?.device;
    delete body.info?.device;

    const serial = body.osInfo?.serial;
    const network = body.networkInterfaces.find((n) => n.default);
    const { mac, ip4 } = network;
    body.primaryMac = mac;
    const program = body.program;

    let deviceQuery;

    if (deviceId) {
      deviceQuery = { _id: new ObjectId(deviceId), removed: false };
    } else {
      deviceQuery = {
        'osInfo.serial': serial,
        networkInterfaces: {
          $elemMatch: { mac, default: true },
        },
        removed: false,
      };
    }

    const existingDevice = await Device.findOne(deviceQuery);

    body.softwareInfringement = await getViolationApps(
      existingDevice?._id || null,
      ip4,
      program,
      softwareChecks
    );

    const result = await saveDeviceAndHistory(deviceQuery, body);

    return res.status(200).json({
      success: true,
      result,
      message: 'Device created successfully',
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
      });
    }

    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
    });
  }
};

module.exports = async (req, res) => {
  await createW10(req, res);
};
