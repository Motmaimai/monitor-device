const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const ObjectID = require('mongodb').ObjectId;
const crypto = require('crypto');

/**
 * Chuẩn hoá tên phần mềm (dùng cho cả device & softwarecheck)
 */
function normalizeAppName(name = '') {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s*v?\d+(\.\d+)*$/, '') // bỏ version cuối
    .replace(/\s+\(.*\)$/, '') // bỏ nội dung trong ngoặc
    .replace(/[^a-z0-9\s\-\_\.]/g, '') // bỏ ký tự lạ
    .replace(/\s+/g, ' ');
}

const ignorePublishers = [
  'Intel Corporation',
  'Realtek Semiconductor',
  'Advanced Micro Devices',
  'NVIDIA Corporation',
];

const ignoreKeywords = [
  '.net',
  'redistributable',
  'driver',
  'framework',
  'runtime',
  'update',
  'windows sdk',
  'visual c++',
  'edge',
  'defender',
  'package',
  'support',
  'vc_redist',
  'ni ',
];

/**
 * Load danh sách phần mềm cần check vi phạm
 */
async function loadSoftwareChecks() {
  const checks = await SoftwareCheck.find({
    removed: false,
    isCheck: true,
  }).lean();

  return checks.map((c) => ({
    ...c,
    normalizedIdentify: normalizeAppName(c.identify),
  }));
}

function matchSoftware(appName, softwareChecks) {
  if (!appName) return null;

  const normalizedApp = normalizeAppName(appName);

  for (const check of softwareChecks) {
    if (!check.normalizedIdentify) continue;

    // Match contains 2 chiều
    if (
      normalizedApp.includes(check.normalizedIdentify) ||
      check.normalizedIdentify.includes(normalizedApp)
    ) {
      return check;
    }
  }
  return null;
}

const softwareDevice = async (req, res) => {
  try {
    const { factory, part } = req.query;
    let factoryFilter = {};
    let partFilter = {};

    if (factory && ObjectID.isValid(factory)) {
      factoryFilter = { 'info.factory': new ObjectID(factory) };
    }

    if (part && ObjectID.isValid(part)) {
      partFilter = { 'info.part': new ObjectID(part) };
    }

    const pipeline = [
      {
        $match: {
          removed: false,
          ...factoryFilter,
          ...partFilter,
        },
      },
      //  Join sang bảng factories
      {
        $lookup: {
          from: 'factories',
          localField: 'info.factory',
          foreignField: '_id', // nếu devices.factory === factories._id
          as: 'factoryInfo',
        },
      },
      { $unwind: { path: '$factoryInfo', preserveNullAndEmptyArrays: true } },
      //  Join sang bảng parts
      {
        $lookup: {
          from: 'parts',
          localField: 'info.part',
          foreignField: '_id', // nếu devices.part === parts._id
          as: 'partInfo',
        },
      },
      { $unwind: { path: '$partInfo', preserveNullAndEmptyArrays: true } },

      { $unwind: '$program' },
      {
        $project: {
          deviceId: '$_id',
          hostname: '$osInfo.hostname',
          username: '$info.username',
          ip4: {
            $let: {
              vars: {
                mainNet: {
                  $first: {
                    $filter: {
                      input: '$networkInterfaces',
                      as: 'ni',
                      cond: { $eq: ['$$ni.default', true] },
                    },
                  },
                },
              },
              in: {
                $ifNull: ['$$mainNet.ip4', null],
              },
            },
          },
          factoryId: '$factoryInfo._id',
          factory: '$factoryInfo.name',
          part: '$partInfo.name',
          partId: '$partInfo._id',
          appPublisher: '$program.Publisher',
          rawName: { $ifNull: ['$program.DisplayName', '$program.appName'] },
          appIdentifier: '$program.appIdentifier',
        },
      },
    ];

    // Find document by id
    const rawPrograms = await Model.aggregate(pipeline).exec();

    // Bước 2: lọc các ứng dụng mặc định của windows
    const features = rawPrograms.filter((app) => {
      const name = app.rawName?.toLowerCase() || '';
      const publisher = app.appPublisher?.toLowerCase() || '';

      const isIgnoredPublisher = ignorePublishers.some((p) => publisher.includes(p.toLowerCase()));
      const isIgnoredKeyword = ignoreKeywords.some((k) => name.includes(k));

      return !isIgnoredPublisher && !isIgnoredKeyword;
    });

    // Bước 3: xử lý trùng trong Node.js
    const uniqueApps = new Map();

    for (const item of features) {
      const rawName = item.rawName || '';
      const canonicalName = normalizeAppName(rawName);
      const hash_key = crypto
        .createHash('sha256')
        .update(canonicalName + rawName)
        .digest('hex');
      if (!hash_key) continue;

      if (!uniqueApps.has(hash_key)) {
        uniqueApps.set(hash_key, {
          name: canonicalName,
          rawName: item.rawName,
          publisher: item.appPublisher,
          identifiers: new Set(),
          devices: new Map(), // tránh trùng thiết bị
        });
      }

      const entry = uniqueApps.get(hash_key);
      if (item.appIdentifier) entry.identifiers.add(item.appIdentifier);
      if (item.deviceId) {
        entry.devices.set(String(item.deviceId), {
          deviceId: String(item.deviceId),
          factoryId: String(item.factoryId),
          partId: String(item.partId),
          hostname: item.hostname,
          username: item.username,
          ip4: item.ip4,
          factory: item.factory,
          part: item.part,
        });
      }
    }

    const softwareChecks = await loadSoftwareChecks();

    // Chuyển Set → Array, Map → Array
    const result = Array.from(uniqueApps.values()).map((app) => {
      const matched = matchSoftware(app.name, softwareChecks);

      return {
        name: app.name,
        publisher: app.publisher,
        rawName: app.rawName,
        identifiers: Array.from(app.identifiers),
        devices: Array.from(app.devices.values()),
        count: app.devices.size,
        softwareCheck: matched
          ? {
              softwareCheckId: matched._id,
              identify: matched.identify,
              levelViolation: matched.levelViolation,
            }
          : null,
      };
    });

    return res.status(200).json({
      success: true,
      result,
      message: 'Successfully found all documents ',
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

module.exports = softwareDevice;
