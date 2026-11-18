const nodeCron = require('node-cron');
const { validateSettingEntries } = require('../../../utils/backupSchedule');
const mongoose = require('mongoose');
const Model = mongoose.model('Setting');
const cronJob = require('@/cron');

const updateBySettingKey = async (req, res) => {
  try {
    validateSettingEntries(req, [{ settingKey: req.params.settingKey, settingValue: req.body?.settingValue }]);
    const settingKey = req.params.settingKey || undefined;

    if (!settingKey) {
      return res.status(202).json({
        success: false,
        result: null,
        message: 'No settingKey provided ',
      });
    }
    const { settingValue } = req.body;
    if (settingKey === 'tracking_device' && (typeof settingValue !== 'string' || !nodeCron.validate(settingValue))) return res.status(400).json({ success: false, message: 'Invalid tracking cron expression' });

    if (!settingValue) {
      return res.status(202).json({
        success: false,
        result: null,
        message: 'No settingValue provided ',
      });
    }
    const result = await Model.findOneAndUpdate(
      { settingKey },
      {
        settingValue,
      },
      {
        new: true, // return the new result instead of the old one
        runValidators: true,
      }
    ).exec();

    if (result)
      req.auditContext = {
        action: 'setting.update',
        resource: { type: 'Setting', id: String(result._id), label: settingKey },
        summary: 'Updated system setting',
        metadata: { settingKey, evidence: 'Setting values are omitted to protect credentials' },
      };
    if (settingKey === 'tracking_device') {
      await cronJob.startTrackingDevice();
    }
    if (settingKey === 'backup_device_history') {
      await cronJob.startDeviceHistoryLogBackupJob();
    }
    if (settingKey === 'backup_audit_log') {
      await cronJob.startAuditLogBackupJob();
    }

    if (!result) {
      return res.status(404).json({
        success: false,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      return res.status(200).json({
        success: true,
        result,
        message: 'we update this document by this id: ' + req.params.id,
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

module.exports = updateBySettingKey;
