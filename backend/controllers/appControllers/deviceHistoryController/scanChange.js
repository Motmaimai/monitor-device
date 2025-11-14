// scanChange.js
const mongoose = require('mongoose');
const DeviceHistory = mongoose.model('DeviceHistory');
const _ = require('lodash');

const pipeline = [
  {
    $match: {
      created: { $gte: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) },
      removed: false,
    },
  },
  { $sort: { created: -1 } },
  {
    $group: {
      _id: '$device',
      first: { $first: '$$ROOT' },
      last: { $last: '$$ROOT' },
      firstCreated: { $first: '$created' },
      lastCreated: { $last: '$created' },
    },
  },
  {
    $lookup: {
      from: 'devices',
      localField: '_id',
      foreignField: '_id',
      as: 'deviceInfo',
    },
  },
  { $unwind: { path: '$deviceInfo', preserveNullAndEmptyArrays: true } },
  {
    $project: {
      deviceId: '$_id',
      firstCreated: 1,
      lastCreated: 1,
      first: 1,
      last: 1,
      'deviceInfo.info': 1,
      'deviceInfo.uuid': 1,
      'deviceInfo.networkInterfaces': 1,
    },
  },
];

const diffObjects = (arrA, arrB, keys) => {
  const isEqualByKeys = (a, b) => keys.every((k) => a[k] === b[k]);

  const onlyInA = arrA.filter((a) => !arrB.some((b) => isEqualByKeys(a, b)));
  const onlyInB = arrB.filter((b) => !arrA.some((a) => isEqualByKeys(a, b)));

  return { onlyInA, onlyInB };
};

function detectChanges(first, last) {
  const result = { hardwareChanged: false, softwareChanged: false, details: {} };

  // === 1) Hardware ===
  const hwKeys = ['cpu', 'osInfo', 'networkInterfaces', 'diskLayout', 'mem'];

  for (const key of hwKeys) {
    if (!first[key] || !last[key]) continue;

    // CPU
    if (key === 'cpu') {
      const cpu1 = { model: first.cpu.model, brand: first.cpu.brand };
      const cpu2 = { model: last.cpu.model, brand: last.cpu.brand };

      if (!_.isEqual(cpu1, cpu2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push('cpu');
      }
    }

    // OS
    if (key === 'osInfo') {
      const osInfo1 = {
        release: first.osInfo.release,
        kernel: first.osInfo.kernel,
        build: first.osInfo.build,
        distro: first.osInfo.distro,
      };
      const osInfo2 = {
        release: last.osInfo.release,
        kernel: last.osInfo.kernel,
        build: last.osInfo.build,
        distro: last.osInfo.distro,
      };

      if (!_.isEqual(osInfo1, osInfo2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push('osInfo');
      }
    }

    // Network
    if (key === 'networkInterfaces') {
      const default1 = (first.networkInterfaces || []).find((x) => x.default);
      const default2 = (last.networkInterfaces || []).find((x) => x.default);

      if (!default1 || !default2) continue;

      const net1 = {
        ip4: default1.ip4,
        mac: default1.mac, // ✅ SỬA: old lấy từ default1
      };
      const net2 = {
        ip4: default2.ip4,
        mac: default2.mac,
      };

      if (!_.isEqual(net1, net2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push('networkInterfaces');
      }
    }

    // Disk layout
    if (key === 'diskLayout') {
      const disk1 = (first.diskLayout || []).map((x) => ({
        size: x.size,
        serialNum: x.serialNum,
      }));
      const disk2 = (last.diskLayout || []).map((x) => ({
        size: x.size,
        serialNum: x.serialNum,
      }));

      const { onlyInA, onlyInB } = diffObjects(disk1, disk2, ['size', 'serialNum']);

      // ✅ đổi sang "có thay đổi 1 bên cũng tính"
      if (onlyInA.length || onlyInB.length) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push('diskLayout');
      }
    }

    // MEM
    if (key === 'mem') {
      const mem1 = { total: first.mem.total };
      const mem2 = { total: last.mem.total };

      if (!_.isEqual(mem1, mem2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push('mem');
      }
    }
  }

  // === 2) Software (program) ===
  const prog1 = first.program || [];
  const prog2 = last.program || [];
  const { onlyInA, onlyInB } = diffObjects(prog1, prog2, ['appIdentifier', 'DisplayName']);

  // ✅ cài thêm HOẶC gỡ bớt cũng tính là thay đổi
  if (onlyInA.length || onlyInB.length) {
    result.softwareChanged = true;
  }

  return result;
}

const scanChange = async (req, res) => {
  try {
    const docs = await DeviceHistory.aggregate(pipeline, { allowDiskUse: true }).exec();

    const changedDevices = [];

    for (const doc of docs) {
      const change = detectChanges(doc.first, doc.last);
      if (change.hardwareChanged || change.softwareChanged) {
        changedDevices.push({
          deviceId: doc._id,
          username: doc.deviceInfo?.info?.username || null,
          ip4: doc.deviceInfo?.networkInterfaces?.[0]?.ip4 || null,
          macs: doc.deviceInfo?.uuid?.macs?.[0] || null,
          firstCreated: doc.firstCreated,
          lastCreated: doc.lastCreated,
          ...change,
        });
      }
    }

    return res.status(200).json({
      success: true,
      result: changedDevices,
      message: 'Result check change',
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      result: null,
      message: err.message,
      error: err,
    });
  }
};

module.exports = scanChange;
