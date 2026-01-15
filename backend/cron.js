const cron = require('node-cron');
const axios = require('axios');
const mongoose = require('mongoose');
const fs = require('fs');
const ObjectID = require('mongodb').ObjectId;

const {
  backupAuditLogLastMonthLogs,
  backupDeviceHistoryLastMonthLogs,
} = require('./services/backupLogServices');

const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const Setting = mongoose.model('Setting');
const DeviceInfringing = mongoose.model('DeviceInfringing');

const DEFAULT_TIMEOUT = 2000;

class CronManager {
  constructor() {
    this.jobs = {};
  }

  /* =======================
   * CRON HELPERS
   * ======================= */

  async getCronTime(settingKey, defaultTime) {
    const setting = await Setting.findOne({ settingKey });
    return setting?.settingValue || defaultTime;
  }

  stopJob(jobKey) {
    if (this.jobs[jobKey]) {
      this.jobs[jobKey].stop();
      this.jobs[jobKey].destroy();
      delete this.jobs[jobKey];
    }
  }

  startJob(jobKey, cronTime, handler) {
    this.stopJob(jobKey);

    this.jobs[jobKey] = cron.schedule(cronTime, handler, {
      scheduled: true,
    });

    console.log(`[CRON] ${jobKey} started with: ${cronTime}`);
  }

  /* =======================
   * CRON STARTERS
   * ======================= */

  async startTrackingDevice() {
    const cronTime = await this.getCronTime('tracking_device', '0 * * * *');

    this.startJob('tracking_device', cronTime, async () => {
      console.log('[CRON] Start tracking device');
      await this.trackingDevice();
      console.log('[CRON] End tracking device');
    });
  }

  async startDeviceHistoryLogBackupJob() {
    const cronTime = await this.getCronTime('backup_device_history', '0 0 1 * *');

    this.startJob('backup_device_history', cronTime, async () => {
      console.log('[CRON] Start backup device history');

      try {
        const { filePath, count } = await backupDeviceHistoryLastMonthLogs();

        if (count > 0 && fs.existsSync(filePath)) {
          await deleteDeviceHistoryLastMonthLogs();
        } else {
          console.warn('[CRON] No device history logs to backup');
        }
      } catch (error) {
        console.error('[CRON] Backup device history FAILED', error);
      }

      console.log('[CRON] End backup device history');
    });
  }

  async startAuditLogBackupJob() {
    const cronTime = await this.getCronTime('backup_audit_log', '0 0 1 * *');

    this.startJob('backup_audit_log', cronTime, async () => {
      console.log('[CRON] Start backup audit log');

      try {
        const { filePath, count } = await backupAuditLogLastMonthLogs();

        if (count > 0 && fs.existsSync(filePath)) {
          await deleteAuditLogLastMonthLogs();
        } else {
          console.warn('[CRON] No audit logs to backup');
        }
      } catch (error) {
        console.error('[CRON] Backup audit log FAILED', error);
      }

      console.log('[CRON] End backup audit log');
    });
  }

  /* =======================
   * TRACKING DEVICE
   * ======================= */

  async trackingDevice() {
    const [softwareChecks, devices] = await Promise.all([
      SoftwareCheck.find({ removed: false, isCheck: true }),
      Device.find({ removed: false }),
    ]);

    for (const device of devices) {
      await this.processDevice(device, softwareChecks);
    }
  }

  async processDevice(device, softwareChecks) {
    const network = device.networkInterfaces?.find((n) => n.default);
    if (!network?.ip4) return;

    try {
      const response = await axios.get(`http://${network.ip4}:1234/tracking`, {
        timeout: DEFAULT_TIMEOUT,
      });

      const updateData = {
        ...response.data.result,
        isOnline: true,
      };

      await Device.findByIdAndUpdate(device._id, updateData);
      await DeviceHistory.create({
        ...updateData,
        device: device._id,
      });

      const violationStatus = await this.getViolationApps(
        device._id,
        network.ip4,
        updateData.program || [],
        softwareChecks
      );

      await Device.findByIdAndUpdate(device._id, {
        softwareInfringement: violationStatus,
      });
    } catch (error) {
      await Device.findByIdAndUpdate(device._id, {
        isOnline: false,
      });
    }
  }

  /* =======================
   * VIOLATION LOGIC
   * ======================= */
  isSameApp = (a, b) => includeApp(this.normalizeName(a), this.normalizeName(b));

  includeApp = (rule, app) => {
    if (rule && app) if (rule.includes(app) || app.includes(rule)) return true;
    return false;
  };

  normalizeName = (name = '') => {
    return name
      .toLowerCase()
      .replace(/\(.*?\)/g, '') // bỏ (x64), (32bit)
      .replace(/[^\w\s]/g, ' ') // bỏ ký tự đặc biệt
      .replace(/\s+/g, ' ')
      .trim();
  };

  async getViolationApps(deviceId, ip4, programs, softwareChecks) {
    const installedApps = programs.map((p) => ({
      raw: p.DisplayName || '',
      name: this.normalizeName(p.DisplayName || ''),
    }));

    const rules = softwareChecks.map((s) => ({
      id: s._id,
      name: this.normalizeName(s.identify),
      keywords: s.keywords.map((k) => this.normalizeName(k.tag)),
    }));

    // Detect violations (in-memory)
    const detected = [];

    for (const app of installedApps) {
      for (const rule of rules) {
        if (
          rule.keywords.some((k) => this.includeApp(k.tag, app.name)) ||
          this.includeApp(rule.name, app.name)
        ) {
          detected.push({
            device: deviceId,
            infringingSoftware: app.raw,
          });
          break;
        }
      }
    }
    const keepIds = [];

    const detectedRegexes = detected.map(
      (v) => new RegExp(this.escapeRegExp(v.infringingSoftware), 'i')
    );
    // Load existing violations once
    const existing = await DeviceInfringing.find({
      device: deviceId,
      removed: false,
      $or: detectedRegexes.map((r) => ({
        infringingSoftware: { $regex: r },
      })),
    });
    const toInsert = detected.filter((d) => {
      return !existing.some((e) => this.isSameApp(e.infringingSoftware, d.infringingSoftware));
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
        this.notifyViolation(ip4, v.infringingSoftware);
      });
    }

    if (existing.length > 0) {
      for (const item of existing) {
        if (!item.confirm) {
          this.notifyViolation(ip4, item.infringingSoftware);
          hasViolation = true;
        }
      }
    }

    return hasViolation;
  }

  // async getViolationApps(deviceId, ip4, programs, softwareChecks) {
  //   let hasViolation = false;

  //   const installedApps = programs.map((p) => p.DisplayName || '');
  //   const bannedApps = softwareChecks.map((s) => s.identify.toLowerCase());

  //   const violations = installedApps.filter((app) =>
  //     bannedApps.some((ban) => app.toLowerCase().includes(ban))
  //   );

  //   const keepIds = [];

  //   for (const app of violations) {
  //     const regex = new RegExp(this.escapeRegExp(app), 'i');

  //     const existing = await DeviceInfringing.find({
  //       device: new ObjectID(deviceId),
  //       removed: false,
  //       infringingSoftware: { $regex: regex },
  //     });

  //     keepIds.push(...existing.map((e) => e._id));

  //     if (existing.length === 0) {
  //       await DeviceInfringing.create({
  //         device: deviceId,
  //         infringingSoftware: app,
  //       });
  //       this.notifyViolation(ip4, app);
  //       hasViolation = true;
  //     } else if (existing.some((e) => !e.confirm)) {
  //       this.notifyViolation(ip4, app);
  //       hasViolation = true;
  //     }
  //   }

  //   if (keepIds.length > 0) {
  //     await DeviceInfringing.updateMany(
  //       {
  //         device: new ObjectID(deviceId),
  //         removed: false,
  //         _id: { $nin: keepIds },
  //       },
  //       {
  //         $set: {
  //           removed: true,
  //           updated: new Date(),
  //         },
  //       }
  //     );
  //   }

  //   return hasViolation;
  // }

  notifyViolation(ip4, software) {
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
  }

  escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}

module.exports = new CronManager();
