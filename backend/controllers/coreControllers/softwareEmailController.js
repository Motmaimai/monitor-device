const mongoose = require('mongoose');
const Joi = require('joi');
const mail = require('../../utils/softwareEmail');
const service = require('../../services/softwareAlertEmail');
const lastTest = new Map();
exports.admin = (req, res, next) =>
  ['admin', 'staffAdmin'].includes(req.admin?.role)
    ? next()
    : res.status(403).json({ success: false, message: 'Administrator access required' });
exports.read = async (req, res) => {
  const config = await service.configuration();
  res.json({
    success: true,
    result: { ...config, smtp_pass: '', hasPassword: Boolean(config.smtp_pass) },
  });
};
exports.save = async (req, res) => {
  try {
    const stored = await service.configuration();
    const config = mail.validate(req.body, stored);
    await mongoose
      .model('Setting')
      .bulkWrite(
        mail.KEYS.map((key) => ({
          updateOne: {
            filter: { settingKey: key },
            update: {
              $set: {
                settingCategory: 'email_settings',
                settingValue: config[key],
                enabled: true,
                removed: false,
              },
            },
            upsert: true,
          },
        }))
      );
    req.auditContext = {
      action: 'email.settings.update',
      resource: { type: 'Setting' },
      summary: 'Updated software notification configuration',
    };
    res.json({ success: true, message: 'Đã lưu cấu hình email' });
  } catch (error) {
    if (error.status === 400)
      return res.status(400).json({ success: false, message: error.message });
    throw error;
  }
};
exports.deliveries = async (req, res) =>
  res.json({
    success: true,
    result: await mongoose
      .model('SoftwareAlertMail')
      .find()
      .sort({ createdAt: -1 })
      .limit(50)
      .select(
        'device payload.hostname payload.newCount recipients deliveredTo status attempts createdAt sentAt errorCode'
      )
      .lean(),
  });
exports.preview = async (req, res) =>
  res.json({
    success: true,
    result: mail.render(
      {
        deviceId: 'example',
        hostname: 'DESKTOP-EXAMPLE',
        username: 'Người sử dụng',
        factoryName: 'Nhà máy 1',
        partName: 'IT',
        detectedAt: new Date(),
        newCount: 1,
        totalCount: 1,
        findings: [
          {
            name: 'Phần mềm mẫu',
            identify: 'Blacklist rule',
            publisher: 'Nhà phát hành',
            version: '1.0',
            level: 'WARNING',
          },
        ],
      },
      await service.configuration()
    ),
  });
exports.test = async (req, res) => {
  const { error, value } = Joi.object({
    recipient: Joi.string()
      .email({ tlds: { allow: false } })
      .max(254)
      .required(),
  }).validate(req.body);
  if (error)
    return res.status(400).json({ success: false, message: 'Email người nhận không hợp lệ' });
  const key = String(req.admin._id);
  if (Date.now() - (lastTest.get(key) || 0) < 30000)
    return res
      .status(429)
      .json({ success: false, message: 'Vui lòng chờ 30 giây trước khi gửi thử lại' });
  const config = await service.configuration();
  if (!config.smtp_host || !config.smtp_user || !config.smtp_pass)
    return res.status(400).json({ success: false, message: 'Hãy lưu đầy đủ cấu hình SMTP trước' });
  if (lastTest.size > 1000) lastTest.clear();
  lastTest.set(key, Date.now());
  const smtp = service.transport(config);
  try {
    await smtp.sendMail({
      from: { name: config.alert_email_brand, address: config.smtp_user },
      to: value.recipient,
      subject: '[SMTP TEST] IT Tracking',
      text: 'Kết nối SMTP của IT Tracking đã hoạt động.',
    });
    req.auditContext = {
      action: 'email.test',
      resource: { type: 'Setting' },
      summary: 'Sent SMTP test',
    };
    return res.json({ success: true, message: 'SMTP đã nhận thư thử' });
  } catch {
    return res
      .status(502)
      .json({
        success: false,
        message: 'Không gửi được thư. Kiểm tra tài khoản, bảo mật và kết nối SMTP.',
      });
  } finally {
    smtp.close();
  }
};
