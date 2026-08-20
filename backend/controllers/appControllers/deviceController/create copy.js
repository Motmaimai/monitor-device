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
  const agentPort = process.env.PORT_AGENT || 54321;
  axios
    .post(
      `http://${ip4}:${agentPort}/hook/violation`,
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
    .replace(/\(.*?\)/g, '') 
    .replace(/[^\w\s]/g, ' ') 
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
    // 1. Tìm kiếm thiết bị cũ trong Database để bóc tách thông tin
    let deviceOld = await Device.findOne(query);

    // Mặc định ban đầu các cờ thay đổi là false
    body.isOsChanged = false;
    body.isHardwareChanged = false;

    // Lấy các giá trị định danh từ object uuid trong body mới gửi lên
    const currentOsId = body.uuid?.os;
    const currentHardwareId = body.uuid?.hardware;

    if (deviceOld) {
      // Lấy các giá trị định danh đang lưu trong DB cũ
      const oldOsId = deviceOld.uuid?.os;
      const oldHardwareId = deviceOld.uuid?.hardware;

      // 2. Kiểm tra lệch mã định danh Hệ điều hành (Cài lại Win)
      if (currentOsId && oldOsId && oldOsId !== currentOsId) {
        body.isOsChanged = true;
      }

      // 3. Kiểm tra lệch mã định danh Phần cứng (Thay mainboard)
      if (currentHardwareId && oldHardwareId && oldHardwareId !== currentHardwareId) {
        body.isHardwareChanged = true;
      }

      // 4. Nếu có biến động, ghi nhận lịch sử định danh cũ vào trường latestInfo
      if (body.isOsChanged || body.isHardwareChanged) {
        body.latestInfo = {
          uuid: deviceOld.uuid || null,
          isOsChanged: deviceOld.isOsChanged ?? false,
          isHardwareChanged: deviceOld.isHardwareChanged ?? false,
          created: deviceOld.created || null
        };
      }
    }
    
    // 5. Tiến hành cập nhật hoặc tạo mới thiết bị (Upsert)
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
    console.log(device);
    
    // 6. Lưu log phiên quét vào bảng History
    await DeviceHistory.create({
      ...body,
      device: device._id,
    });

    return device;
  } catch (error) {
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
    const network = body.networkInterfaces?.find((n) => n.default);
    const { mac, ip4 } = network;
    body.primaryMac = mac;
    const program = body.program;

    // Trích xuất cặp mã chiến lược nằm bên trong object body.uuid có sẵn của anh
    const osId = body.uuid?.os;
    const hardwareId = body.uuid?.hardware;

    let deviceQuery;

    if (deviceId) {
      deviceQuery = { _id: new ObjectID(deviceId), removed: false };
    } else {
      // LOGIC KIỂM TRA SONG SONG: Tìm theo uuid.os HOẶC uuid.hardware có sẵn trong DB
      deviceQuery = {
        removed: false,
        $or: [
          { 'uuid.os': osId },
          { 'uuid.hardware': hardwareId }
        ]
      };

      // Phương án dự phòng (Fallback): Nếu vì lý do gì đó Agent gửi lên không có cụm uuid này
      if (!osId && !hardwareId && serial) {
        deviceQuery = { 'osInfo.serial': serial, removed: false };
      }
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
      message: 'Device processed successfully with native tracking object',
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