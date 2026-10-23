const cron = require('node-cron');
const axios = require('axios');
const mongoose = require('mongoose');
const fs = require('fs');

const {
  backupAuditLogLastMonthLogs,
  backupDeviceHistoryLastMonthLogs,
} = require('./services/backupLogServices');

const {
  deleteDeviceHistoryLastMonthLogs,
  deleteAuditLogLastMonthLogs,
} = require('./services/logCleanup');

const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
const SoftwareCheck = mongoose.model('SoftwareCheck');
const Setting = mongoose.model('Setting');

const { ONLINE_WINDOW_MS } = require('./utils/deviceStatus');

const DEFAULT_TIMEOUT = 2000;
// Same window the reports use to decide "online", so the flag and the reports agree.
const OFFLINE_TIMEOUT = ONLINE_WINDOW_MS; // 10 phút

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

  async startCheckDeviceOnlineJob() {
    const cronTime = await this.getCronTime(
      'check_device_online',
      '*/2 * * * *' // mặc định mỗi 2 phút
    );

    this.startJob('check_device_online', cronTime, async () => {
      console.log('[CRON] Start check device online status');

      try {
        await this.checkDeviceOnlineStatus();
      } catch (error) {
        console.error('[CRON] Check device online FAILED', error);
      }

      console.log('[CRON] End check device online status');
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
      const response = await axios.get(`http://${network.ip4}:54321/tracking`, {
        timeout: DEFAULT_TIMEOUT,
      });

      const trackingResult = response.data.result || {};
      const programs = trackingResult.program || [];

      // Quét phần mềm vi phạm trực tiếp trong bộ nhớ
      const violationResult = this.getViolationApps(network.ip4, programs, softwareChecks);

      const updateData = {
        ...trackingResult,
        isOnline: true,
        softwareInfringement: violationResult.softwareInfringement,
        infringingSoftware: violationResult.infringingSoftware,
      };

      await Device.findByIdAndUpdate(device._id, updateData);
      await DeviceHistory.create({
        ...updateData,
        device: device._id,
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

  getViolationApps(ip4, programs, softwareChecks) {
    const installedApps = programs.map((p) => ({
      raw: p.DisplayName || p.appName || p.appIdentifier || '',
      name: this.normalizeName(p.DisplayName || p.appName || p.appIdentifier || ''),
    }));

    const rules = softwareChecks.map((s) => ({
      identify: s.identify,
      levelViolation: s.levelViolation,
      note: s.note,
      name: this.normalizeName(s.identify),
      keywords: (s.keywords || []).map((k) => this.normalizeName(k.tag)),
    }));

    const detected = [];

    for (const app of installedApps) {
      for (const rule of rules) {
        const isMatched =
          this.includeApp(rule.name, app.name) ||
          rule.keywords.some((k) => this.includeApp(k, app.name));

        if (isMatched) {
          const isExisted = detected.some((d) => d.identify === rule.identify);
          if (!isExisted) {
            detected.push({
              identify: rule.identify,
              levelViolation: rule.levelViolation,
              note: rule.note,
              detectedName: app.raw,
            });
          }
          break;
        }
      }
    }

    // Gửi hook cảnh báo nếu phát hiện vi phạm
    if (detected.length > 0 && ip4) {
      detected.forEach((v) => {
        this.notifyViolation(ip4, v.identify);
      });
    }

    return {
      softwareInfringement: detected.length > 0,
      infringingSoftware: detected,
    };
  }

  async checkDeviceOnlineStatus() {
    const threshold = new Date(Date.now() - OFFLINE_TIMEOUT);

    const result = await Device.updateMany(
      {
        removed: false,
        isOnline: true,
        lastSeen: { $lt: threshold },
      },
      {
        $set: {
          isOnline: false,
          updated: new Date(),
        },
      }
    );

    if (result.modifiedCount > 0) {
      console.log(`[CRON] Set offline ${result.modifiedCount} devices`);
    }
  }

  notifyViolation(ip4, software) {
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
  }
}

module.exports = new CronManager();