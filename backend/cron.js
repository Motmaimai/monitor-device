const cron = require('node-cron');
const axios = require('axios');
const mongoose = require('mongoose');
const {
  backupAuditLogLastMonthLogs,
  backupDeviceHistoryLastMonthLogs,
} = require('./services/backupLogServices');
const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const Setting = mongoose.model('Setting');
const DeviceInfringing = mongoose.model('DeviceInfringing');
const ObjectID = require('mongodb').ObjectId;

class CronManager {
  constructor() {
    this.jobs = {};
  }

  async startTrackingDevice() {
    const cronEx = await Setting.findOne({
      settingKey: 'tracking_device',
    });

    const cronTime = cronEx?.settingValue || '0 * * * *';

    // stop job cũ nếu tồn tại
    if (this.jobs.tracking_device) {
      this.jobs.tracking_device.stop();
      this.jobs.tracking_device.destroy();
    }

    this.jobs.tracking_device = cron.schedule(
      cronTime,
      async () => {
        console.log('[CRON] Start tracking device');
        this.trackingDevice();
        console.log('[CRON] End tracking device');
      },
      { scheduled: true }
    );

    console.log('[CRON] tracking_device started with:', cronTime);
  }

  async startDeviceHistoryLogBackupJob() {
    const cronEx = await Setting.findOne({
      settingKey: 'backup_device_history',
    });

    const cronTime = cronEx?.settingValue || '0 0 1 * *';

    // stop job cũ nếu tồn tại
    if (this.jobs.backup_device_history) {
      this.jobs.backup_device_history.stop();
      this.jobs.backup_device_history.destroy();
    }

    this.jobs.backup_device_history = cron.schedule(
      cronTime,
      async () => {
        console.log('[CRON] Start backup device history');
        try {
          const { filePath, count } = await backupDeviceHistoryLastMonthLogs();

          if (count > 0 && fs.existsSync(filePath)) {
            await deleteDeviceHistoryLastMonthLogs();
          } else {
            console.warn('⚠️ Không có log để backup');
          }
        } catch (err) {
          console.error('❌ Backup log FAILED', err);
        }
        console.log('[CRON] End backup device history');
      },
      { scheduled: true }
    );

    console.log('[CRON] backup_device_history started with:', cronTime);
  }

  async startAuditLogLogBackupJob() {
    const cronEx = await Setting.findOne({
      settingKey: 'backup_audit_log',
    });

    const cronTime = cronEx?.settingValue || '0 0 1 * *';

    // stop job cũ nếu tồn tại
    if (this.jobs.backup_audit_log) {
      this.jobs.backup_audit_log.stop();
      this.jobs.backup_audit_log.destroy();
    }

    this.jobs.backup_audit_log = cron.schedule(
      cronTime,
      async () => {
        console.log('[CRON] Start backup audit log');
        try {
          const { filePath, count } = await backupAuditLogLastMonthLogs();

          if (count > 0 && fs.existsSync(filePath)) {
            await deleteAuditLogLastMonthLogs();
          } else {
            console.warn('⚠️ Không có log để backup');
          }
        } catch (err) {
          console.error('❌ Backup log FAILED', err);
        }
        console.log('[CRON] End backup audit log');
      },
      { scheduled: true }
    );

    console.log('[CRON] backup_audit_log started with:', cronTime);
  }

  stopTrackingDevice() {
    if (this.jobs.tracking_device) {
      this.jobs.tracking_device.stop();
      this.jobs.tracking_device.destroy();
      delete this.jobs.tracking_device;
    }
  }

  trackingDevice = async () => {
    const listCheck = await SoftwareCheck.find({ removed: false, isCheck: true });
    const devices = await Device.find({ removed: false }).populate();
    devices.forEach((device) => {
      const network = device.networkInterfaces.find((x) => {
        return x.default;
      });
      if (network?.ip4) {
        const url = `http://${network.ip4}:1234/tracking`;
        axios
          .get(url)
          .then(async (response) => {
            const updateData = {
              ...response.data.result,
              isOnline: true,
            };

            Device.findOneAndUpdate(
              { _id: new ObjectID(device._id) },
              { $set: updateData },
              { new: true, upsert: true }
            ).catch(() => {});

            new DeviceHistory({
              ...updateData,
              device: device._id,
            })
              .save()
              .catch(() => {});

            this.getViolationApps(
              device._id,
              network.ip4,
              updateData.program || [],
              listCheck
            ).then((status) => {
              Device.findByIdAndUpdate(
                { _id: new ObjectID(device._id) },
                {
                  softwareInfringement: status,
                },
                { new: true, upsert: true }
              ).catch(() => {});
            });
          })
          .catch(async (error) => {
            Device.findOneAndUpdate(
              { _id: new ObjectID(device._id) },
              { $set: { isOnline: false } },
              { new: true, upsert: true }
            ).catch(() => {});
          });
      }
    });
  };

  violationDevice = (ip4, software) => {
    const url = `http://${ip4}:1234/hook/violation`;
    axios
      .post(
        url,
        { message: software },
        {
          timeout: 2000,
          validateStatus: () => true, // ❗ KHÔNG throw dù 500
        }
      )
      .catch(() => {
        console.error('[violationDevice error]');
      });
  };

  getViolationApps = async (id, ip4, program, softwareChecks) => {
    let status = false;
    const installedApps = program.map((p) => p.DisplayName);
    const bannedApps = softwareChecks.map((s) => s.identify);

    const violation = bannedApps.filter((app) =>
      installedApps.some((installed) => installed.toLowerCase().includes(app.toLowerCase()))
    );
    let keepIds = [];
    for (const app of violation) {
      const safeRegex = new RegExp(this.escapeRegExp(app.toLowerCase().trim()), 'i');
      const infringings = await DeviceInfringing.find({
        removed: false,
        device: new ObjectID(id),
        infringingSoftware: { $regex: safeRegex },
      });
      keepIds.push(...infringings.map((i) => i._id));
      if (infringings.length === 0) {
        await new DeviceInfringing({
          device: id,
          infringingSoftware: app,
        }).save();
        this.violationDevice(ip4, app);
        status = true;
      } else {
        for (const item of infringings) {
          if (!item.confirm) {
            this.violationDevice(ip4, app);
            status = true;
          }
        }
      }
    }

    await DeviceInfringing.updateMany(
      {
        device: new ObjectID(id),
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
    return status;
  };
  escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

module.exports = new CronManager();
