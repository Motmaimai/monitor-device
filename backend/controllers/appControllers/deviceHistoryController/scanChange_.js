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
  // 4️⃣ Join sang bảng devices
  {
    $lookup: {
      from: 'devices',
      localField: '_id',
      foreignField: '_id', // nếu devices._id === device_histories.deviceId
      as: 'deviceInfo',
    },
  },
  { $unwind: { path: '$deviceInfo', preserveNullAndEmptyArrays: true } },
  // 5️⃣ Chỉ lấy các trường cần thiết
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

  // --- 1️⃣ So sánh phần cứng ---
  const hwKeys = ['cpu', 'osInfo', 'networkInterfaces', 'diskLayout', 'mem'];
  for (const key of hwKeys) {
    if (key === 'cpu') {
      let cpu1 = {
        model: first[key]['model'],
        brand: first[key]['brand'],
      };
      let cpu2 = {
        model: last[key]['model'],
        brand: last[key]['brand'],
      };
      if (!_.isEqual(cpu1, cpu2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push(key);
      }
    }
    if (key === 'osInfo') {
      let osInfo1 = {
        release: first[key]['release'],
        kernel: first[key]['kernel'],
        build: first[key]['build'],
        distro: first[key]['distro'],
      };
      let osInfo2 = {
        release: last[key]['release'],
        kernel: last[key]['kernel'],
        build: last[key]['build'],
        distro: last[key]['distro'],
      };
      if (!_.isEqual(osInfo1, osInfo2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push(key);
      }
    }
    if (key === 'networkInterfaces') {
      let default1 = first[key].find((x) => x.default);
      let default2 = last[key].find((x) => x.default);

      let networkInterfaces1 = {
        ip4: default1.ip4,
        mac: default2.mac,
      };
      let networkInterfaces2 = {
        ip4: default2.ip4,
        mac: default2.mac,
      };

      if (!_.isEqual(networkInterfaces1, networkInterfaces2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push(key);
      }
    }
    if (key === 'diskLayout') {
      let diskLayout1 = first[key].map((x) => {
        return {
          size: x.size,
          serialNum: x.serialNum,
        };
      });
      let diskLayout2 = last[key].map((x) => {
        return {
          size: x.size,
          serialNum: x.serialNum,
        };
      });

      const { onlyInA, onlyInB } = diffObjects(diskLayout1, diskLayout2, ['size', 'serialNum']);

      if (onlyInA.length && onlyInB.length) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push(key);
      }
    }

    if (key === 'mem') {
      let mem1 = {
        total: first[key]['total'],
      };
      let mem2 = {
        total: last[key]['total'],
      };
      if (!_.isEqual(mem1, mem2)) {
        result.hardwareChanged = true;
        result.details.hardware = result.details.hardware || [];
        result.details.hardware.push(key);
      }
    }
  }

  // --- 2️⃣ So sánh phần mềm ---

  const { onlyInA, onlyInB } = diffObjects(first.program, last.program, [
    'appIdentifier',
    'DisplayName',
  ]);
  if (onlyInA.length && onlyInB.length) {
    result.softwareChanged = true;
  }

  return result;
}

const scanChange = async (req, res) => {
  const cursor = await DeviceHistory.aggregate(pipeline, { allowDiskUse: true }).exec();

  const changedDevices = [];

  for await (const doc of cursor) {
    const change = detectChanges(doc.first, doc.last);
    if (change.hardwareChanged || change.softwareChanged) {
      changedDevices.push({
        deviceId: doc._id,
        username: doc.deviceInfo?.info.username || null,
        ip4: doc.deviceInfo?.networkInterfaces[0].ip4 || null,
        macs: doc.deviceInfo?.uuid?.macs[0] || null,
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
};

module.exports = scanChange;
