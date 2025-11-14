const mongoose = require('mongoose');
const Model = mongoose.model('DeviceHistory');
const { ObjectId } = require('mongodb');
const _ = require('lodash');

const getChangedFields = (first, last) => {
  const diff = {};
  const hwKeys = ['cpu', 'osInfo', 'networkInterfaces', 'diskLayout', 'mem', 'program'];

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
        diff[key] = {
          old: cpu1,
          new: cpu2,
        };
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
        diff[key] = {
          old: osInfo1,
          new: osInfo2,
        };
      }
    }

    if (key === 'networkInterfaces') {
      let default1 = first[key].find((x) => x.default);
      let default2 = last[key].find((x) => x.default);

      let networkInterfaces1 = {
        ip4: default1.ip4,
        mac: default1.mac,
      };
      let networkInterfaces2 = {
        ip4: default2.ip4,
        mac: default2.mac,
      };

      if (!_.isEqual(networkInterfaces1, networkInterfaces2)) {
        diff[key] = {
          old: networkInterfaces1,
          new: networkInterfaces2,
        };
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
        diff[key] = { old: onlyInA, new: onlyInB };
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
        diff[key] = {
          old: mem1,
          new: mem2,
        };
      }
    }
    if (key === 'program') {
      let program1 = first[key];
      let program2 = last[key];
      const { onlyInA, onlyInB } = diffObjects(program1, program2, [
        'appIdentifier',
        'DisplayName',
      ]);
      if (onlyInA.length && onlyInB.length) {
        diff[key] = { old: onlyInA, new: onlyInB };
      }
    }
  }

  return diff;
};

const diffObjects = (arrA, arrB, keys) => {
  const isEqualByKeys = (a, b) => keys.every((k) => a[k] === b[k]);

  const onlyInA = arrA.filter((a) => !arrB.some((b) => isEqualByKeys(a, b)));
  const onlyInB = arrB.filter((b) => !arrA.some((a) => isEqualByKeys(a, b)));

  return { onlyInA, onlyInB };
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
  try {
    const cursor = await Model.aggregate(pipeline, { allowDiskUse: true }).exec();

    let arrayDiff = [];

    for await (const doc of cursor) {
      let first = doc.first;
      let last = doc.last;

      let diff = getChangedFields(first, last);

      if (Object.keys(diff).length > 0) {
        arrayDiff.push({
          first: first.updated,
          last: last.updated,
          diff: diff,
        });
      }
    }

    return res.status(200).json({
      success: true,
      result: arrayDiff,
      message: 'Result check change',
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

module.exports = checkChangeDetailDevice;
