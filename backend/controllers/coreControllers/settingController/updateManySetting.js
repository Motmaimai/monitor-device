const { validateSettingEntries } = require('../../../utils/backupSchedule');
const mongoose = require('mongoose');
const Model = mongoose.model('Setting');
const cronJob = require('@/cron');

const updateManySetting = async (req, res) => {
  try {
    if (!Array.isArray(req.body?.settings)) return res.status(400).json({ success: false, message: 'Settings must be an array' });
    validateSettingEntries(req, req.body.settings);
    // req/body = [{settingKey:"",settingValue}]
    let settingsHasError = false;
    const updateDataArray = [];
    const { settings } = req.body;

    for (const setting of settings) {
      if (!setting.hasOwnProperty('settingKey') || !setting.hasOwnProperty('settingValue')) {
        settingsHasError = true;
        break;
      }

      const { settingKey, settingValue } = setting;

      updateDataArray.push({
        updateOne: {
          filter: { settingKey: settingKey },
          update: { settingValue: settingValue },
        },
      });
    }

    if (updateDataArray.length === 0) {
      return res.status(202).json({
        success: false,
        result: null,
        message: 'No settings provided ',
      });
    }
    if (settingsHasError) {
      return res.status(202).json({
        success: false,
        result: null,
        message: 'Settings provided has Error',
      });
    }
    const result = await Model.bulkWrite(updateDataArray);

    req.auditContext = {
      action: 'setting.bulk-update',
      resource: { type: 'Setting' },
      summary: 'Updated system settings',
      metadata: {
        settingKeys: settings.map((s) => s.settingKey),
        matchedCount: result?.matchedCount ?? result?.nMatched,
        modifiedCount: result?.modifiedCount,
        evidence: 'Values omitted; counts describe partial writes if subsequent scheduling fails',
      },
    };
    for (const setting of settings) {
      const { settingKey } = setting;
      if (settingKey === 'tracking_device') {
        await cronJob.startTrackingDevice();
      }
      if (settingKey === 'backup_device_history') {
        await cronJob.startDeviceHistoryLogBackupJob();
      }
      if (settingKey === 'backup_audit_log') {
        await cronJob.startAuditLogBackupJob();
      }
    }

    if (!result || (result.matchedCount ?? result.nMatched ?? 0) < 1) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No settings found by to update',
      });
    } else {
      return res.status(200).json({
        success: true,
        result: [],
        message: 'we update all settings',
      });
    }
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    // If error is thrown by Mongoose due to required validations
    if (error.name == 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
        error: error,
      });
    } else {
      // Server Error
      return res.status(500).json({
        success: false,
        result: null,
        message: error.message,
        error: error,
      });
    }
  }
};

module.exports = updateManySetting;
