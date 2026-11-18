const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const crypto = require('crypto');
const { normalizeAppName, loadSoftwareChecks, matchSoftware } = require('@/utils/softwareHelper');
const { baseStages } = require('./inventoryPipeline');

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

const softwareDevice = async (req, res) => {
  try {
    const pipeline = [
      ...baseStages('program', req.query),
      { $unwind: '$program' },
      {
        $project: {
          deviceId: '$_id',
          hostname: '$hostname',
          username: '$username',
          ip4: '$ip4',
          factoryId: '$factoryInfo._id',
          factory: '$factoryInfo.name',
          part: '$partInfo.name',
          partId: '$partInfo._id',
          appPublisher: { $ifNull: ['$program.Publisher', '$program.appPublisher'] },
          appVersion: { $ifNull: ['$program.DisplayVersion', '$program.appVersion'] },
          program: '$program',
          rawName: { $ifNull: ['$program.DisplayName', '$program.appName'] },
          appIdentifier: '$program.appIdentifier',
        },
      },
    ];

    const rawPrograms = await Model.aggregate(pipeline).exec();

    // Bước 2: lọc các ứng dụng mặc định của windows
    const softwareChecks = await loadSoftwareChecks();
    const features = rawPrograms.map((app) => ({ ...app, matched: matchSoftware(app.program, softwareChecks) })).filter((app) => {
      if (app.matched) return true;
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
        .update(JSON.stringify([canonicalName, item.appPublisher, item.appVersion, item.appIdentifier, item.matched?._id]))
        .digest('hex');
      if (!hash_key) continue;

      if (!uniqueApps.has(hash_key)) {
        uniqueApps.set(hash_key, {
          name: canonicalName,
          rawName: item.rawName,
          matched: item.matched,
          publisher: item.appPublisher,
          version: item.appVersion,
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

    // Chuyển Set → Array, Map → Array
    const result = Array.from(uniqueApps.values()).map((app) => {
      const matched = app.matched;

      return {
        name: app.name,
        publisher: app.publisher,
        version: app.version,
        rawName: app.rawName,
        identifiers: Array.from(app.identifiers),
        devices: Array.from(app.devices.values()),
        count: app.devices.size,
        softwareCheck: matched
          ? {
              softwareCheckId: matched._id,
              identify: matched.identify,
              levelViolation: matched.levelViolation,
              match: matched.match,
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
