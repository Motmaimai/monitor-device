const mongoose = require('mongoose');
const axios = require('axios');
const ObjectID = require('mongodb').ObjectId;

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

  if (!deviceId) {
    return detected.length > 0;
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

/* -------------------- Save Device + History -------------------- */

const saveDeviceAndHistory = async (query, body) => {
  try {
    let deviceOld = await Device.findOne(query);

    if (JSON.stringify(deviceOld?.uuid) !== JSON.stringify(body?.uuid)) {
      const latestInfo = {
        uuid: deviceOld?.uuid,
        created: deviceOld?.created,
      };
      body.latestInfo = latestInfo;
    }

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
      deviceQuery = { _id: new ObjectID(deviceId), removed: false };
    } else {
      deviceQuery = {
        'osInfo.serial': serial,
        // networkInterfaces: {
        //   $elemMatch: { mac, default: true },
        // },
        primaryMac: mac,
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
