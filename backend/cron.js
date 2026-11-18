const { loadSoftwareChecks, evaluateSoftware, newUnlicensedViolations, isProgramInventory } = require('./utils/softwareHelper');
const cron = require('node-cron');
const axios = require('axios');
const mongoose = require('mongoose');


const Device = mongoose.model('Device');
const DeviceHistory = mongoose.model('DeviceHistory');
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
      this.jobs[jobKey].destroy?.();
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

  async startDeviceHistoryLogBackupJob() { return this.startBackupJobs(); }
  async startAuditLogBackupJob() { return this.startBackupJobs(); }

  async runMonthlyBackup(kind, config) {
    const { occurrence } = require('./utils/backupSchedule');
    const now = new Date();
    if (now < occurrence(config[kind], config.timezone, now, false)) return;
    const local = new Date(now.getTime() + (config.timezone === 'UTC' ? 0 : 7 * 3600000));
    const scheduledPeriod = local.toISOString().slice(0, 7);
    try {
      await require('./services/backupManager').service().start(kind, { timezone: config.timezone, scheduledPeriod });
    } catch (error) {
      // A busy worker will be retried by hourly reconciliation; no overlapping purges.
      console.error('[BACKUP] Scheduled job deferred or failed', kind, error.status || error.code || error.message);
    }
  }

  async startBackupJobs() {
    const previous = this.backupConfiguration || Promise.resolve();
    const configuration = previous.catch(() => {}).then(async () => {
      const config = await require('./services/backupSchedules').readSchedules();
      for (const kind of ['DeviceHistory', 'AuditLog']) {
        const key = kind === 'DeviceHistory' ? 'backup_device_history' : 'backup_audit_log';
        this.stopJob(key);
        this.jobs[key] = cron.schedule(config[kind].cron, () => this.runMonthlyBackup(kind, config), { scheduled: true, timezone: config.timezone });
      }
      this.stopJob('backup_reconcile');
      this.jobs.backup_reconcile = cron.schedule('15 * * * *', async () => {
        for (const kind of ['DeviceHistory', 'AuditLog']) await this.runMonthlyBackup(kind, config);
      }, { scheduled: true, timezone: config.timezone });
      await require('./services/backupManager').service().init();
      await require('./services/backupManager').service().recover();
      // Recover a missed monthly run after a restart without archiving the current month.
      for (const kind of ['DeviceHistory', 'AuditLog']) await this.runMonthlyBackup(kind, config);
    });
    this.backupConfiguration = configuration;
    try { return await configuration; } finally { if (this.backupConfiguration === configuration) this.backupConfiguration = null; }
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
    // Also refresh saved inventory for offline agents and unchanged snapshots.
    require('./services/softwareReevaluation').scheduleSoftwareReevaluation();
    const [softwareChecks, devices] = await Promise.all([
      loadSoftwareChecks(),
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
      const programs = trackingResult.program;

      // Quét phần mềm vi phạm trực tiếp trong bộ nhớ
      if (!isProgramInventory(programs)) throw new Error('Agent returned invalid software inventory');
      const violationResult = this.getViolationApps(network.ip4, programs, softwareChecks, device.licensedSoftware, device.infringingSoftware);

      const updateData = {
        ...trackingResult,
        isOnline: true,
        softwareInfringement: violationResult.softwareInfringement,
        infringingSoftware: violationResult.infringingSoftware,
      };
      delete updateData.licensedSoftware;

      const updated = await Device.findOneAndUpdate({ _id: device._id, removed: false, updated: device.updated }, updateData);
      if (!updated) return; // A concurrent inventory/license change wins; next scan reconciles.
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

  getViolationApps(ip4, programs, softwareChecks, licenses = [], previous = []) {
    const { violations, hasUnlicensed } = evaluateSoftware(programs, softwareChecks, licenses);
    for (const v of newUnlicensedViolations(violations, previous)) {
      if (ip4) this.notifyViolation(ip4, v.detectedName);
    }
    return { softwareInfringement: hasUnlicensed, infringingSoftware: violations };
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
