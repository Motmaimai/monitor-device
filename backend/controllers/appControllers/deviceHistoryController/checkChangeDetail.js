// checkChangeDetail.js
const mongoose = require('mongoose');
const Model = mongoose.model('DeviceHistory');
const { ObjectId } = require('mongodb');
const _ = require('lodash');

const diffObjects = (arrA, arrB, keys) => {
  const isEqualByKeys = (a, b) => keys.every((k) => a[k] === b[k]);

  const onlyInA = arrA.filter((a) => !arrB.some((b) => isEqualByKeys(a, b)));
  const onlyInB = arrB.filter((b) => !arrA.some((a) => isEqualByKeys(a, b)));

  return { onlyInA, onlyInB };
};

const getChangedFields = (first, last) => {
  const diff = {};
  const hwKeys = ['cpu', 'osInfo', 'networkInterfaces', 'diskLayout', 'mem', 'program'];

  for (const key of hwKeys) {
    if (!first[key] || !last[key]) continue;

    if (key === 'cpu') {
      const cpu1 = {
        model: first.cpu.model,
        brand: first.cpu.brand,
      };
      const cpu2 = {
        model: last.cpu.model,
        brand: last.cpu.brand,
      };
      if (!_.isEqual(cpu1, cpu2)) {
        diff.cpu = { old: cpu1, new: cpu2 };
      }
    }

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
        diff.osInfo = { old: osInfo1, new: osInfo2 };
      }
    }

    if (key === 'networkInterfaces') {
      const default1 = (first.networkInterfaces || []).find((x) => x.default);
      const default2 = (last.networkInterfaces || []).find((x) => x.default);

      if (!default1 || !default2) continue;

      const networkInterfaces1 = {
        ip4: default1.ip4,
        mac: default1.mac, // ✅ SỬA: old lấy từ first
      };
      const networkInterfaces2 = {
        ip4: default2.ip4,
        mac: default2.mac,
      };

      if (!_.isEqual(networkInterfaces1, networkInterfaces2)) {
        diff.networkInterfaces = {
          old: networkInterfaces1,
          new: networkInterfaces2,
        };
      }
    }

    if (key === 'diskLayout') {
      const diskLayout1 = (first.diskLayout || []).map((x) => ({
        size: x.size,
        serialNum: x.serialNum,
      }));
      const diskLayout2 = (last.diskLayout || []).map((x) => ({
        size: x.size,
        serialNum: x.serialNum,
      }));

      const { onlyInA, onlyInB } = diffObjects(diskLayout1, diskLayout2, ['size', 'serialNum']);

      // ✅ giống với scanChange: chỉ cần một bên thay đổi là ghi nhận
      if (onlyInA.length || onlyInB.length) {
        diff.diskLayout = { old: onlyInA, new: onlyInB };
      }
    }

    if (key === 'mem') {
      const mem1 = { total: first.mem.total };
      const mem2 = { total: last.mem.total };

      if (!_.isEqual(mem1, mem2)) {
        diff.mem = { old: mem1, new: mem2 };
      }
    }

    if (key === 'program') {
      const program1 = first.program || [];
      const program2 = last.program || [];
      const { onlyInA, onlyInB } = diffObjects(program1, program2, [
        'appIdentifier',
        'DisplayName',
      ]);

      // ✅ giống scanChange: cài thêm HOẶC gỡ bớt cũng ghi nhận
      if (onlyInA.length || onlyInB.length) {
        diff.program = { old: onlyInA, new: onlyInB };
      }
    }
  }

  return diff;
};

const checkChangeDetailDevice = async (req, res) => {
  const pipeline = [
    {
      $match: {
        created: { $gte: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) },
        removed: false,
        device: new ObjectId(req.params.deviceId),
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

  try {
    const docs = await Model.aggregate(pipeline, { allowDiskUse: true }).exec();

    const arrayDiff = [];

    for (const doc of docs) {
      const first = doc.first;
      const last = doc.last;

      const diff = getChangedFields(first, last);

      if (Object.keys(diff).length > 0) {
        arrayDiff.push({
          first: first.updated,
          last: last.updated,
          diff,
        });
      }
    }

    return res.status(200).json({
      success: true,
      result: arrayDiff,
      message: 'Result check change',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = checkChangeDetailDevice;
