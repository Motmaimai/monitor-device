const mongoose = require('mongoose');
const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const { ObjectId } = require('mongodb');
const fs = require('fs');

const cron = require('node-cron');
const axios = require('axios');
const { backupLastMonthLogs } = require('./services/backupLogServices');
const { deleteLastMonthLogs } = require('./services/logCleanup');

exports.taskTrackingDevice = cron.schedule(
  '0 * * * *',
  () => {
    console.log('Start Job');
    trackingDevice();
    console.log('End Start Job');
  },
  {
    scheduled: false,
  }
);

const trackingDevice = async () => {
  const listCheck = await SoftwareCheck.find({ removed: false, is_check: true });
  const devices = await Device.find({ removed: false }).populate();
  devices.forEach((device) => {
    const network = device.networkInterfaces.find((x) => {
      return x.default;
    });

    const url = `http://${network.ip4}:1234/tracking`;
    axios
      .get(url)
      .then(async (response) => {
        let updateData = response.data.result;
        updateData.isOnline = true;
        const program = updateData.program;

        const violatedSoftwares = getViolationApps(program, listCheck);

        updateData.softwareInfringement = false;
        if (violatedSoftwares.length > 0) {
          violatedSoftwares.forEach((element) => {
            violationDevice(network.ip4, element);
          });
          updateData.softwareInfringement = true;
        }

        const update = await Device.findOneAndUpdate(
          { _id: new ObjectId(device._id) },
          { $set: updateData },
          { new: true, upsert: true }
        );

        const history = await new DeviceHistory({
          ...updateData,
          device: device._id,
        }).save();
      })
      .catch(async (error) => {
        const update = await Device.findOneAndUpdate(
          { _id: new ObjectId(device._id) },
          { $set: { isOnline: false } },
          { new: true, upsert: true }
        );
      });
  });
};

const violationDevice = (ip4, software) => {
  const url = `http://${ip4}:1234/hook/violation`;
  axios
    .post(url, { message: software })
    .then((response) => {
      console.log('Checking');
    })
    .catch((error) => {});
};

const getViolationApps = (program, softwareChecks) => {
  const installedApps = program.map((p) => p.DisplayName);
  const bannedApps = softwareChecks.map((s) => s.identify);
  return installedApps.filter((app) =>
    bannedApps.some((ban) => app.toLowerCase().includes(ban.toLowerCase()))
  );
};

exports.startLogBackupJob = cron.schedule(
  '0 0 1 * *',
  async () => {
    console.log('⏰ Start monthly log backup');

    try {
      const { filePath, count } = await backupLastMonthLogs();

      if (count > 0 && fs.existsSync(filePath)) {
        await deleteLastMonthLogs();
      } else {
        console.warn('⚠️ Không có log để backup');
      }
    } catch (err) {
      console.error('❌ Backup log FAILED', err);
    }
  },
  {
    scheduled: false,
  }
);
