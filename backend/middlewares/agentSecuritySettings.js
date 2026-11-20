const mongoose = require('mongoose');
const keys = ['client_password', 'password_device'];
const contains = (value) =>
  value &&
  typeof value === 'object' &&
  (keys.includes(String(value.settingKey || '').toLowerCase()) ||
    Object.entries(value).some(
      ([key, item]) => keys.includes(key.toLowerCase()) || contains(item)
    ));
const redact = (value) => {
  if (Array.isArray(value)) return value.map(redact);
  if (
    !value ||
    typeof value !== 'object' ||
    value instanceof Date ||
    value.toHexString ||
    Buffer.isBuffer(value)
  )
    return value;
  if (value.toObject) value = value.toObject();
  if (keys.includes(value.settingKey)) return { ...value, settingValue: '' };
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, keys.includes(key) ? '' : redact(item)])
  );
};
module.exports = async (req, res, next) => {
  const admin = ['admin', 'staffAdmin'].includes(req.admin?.role);
  if (admin) return next();
  const json = res.json.bind(res);
  res.json = (value) => json(redact(value));
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const tail = decodeURIComponent(req.path.split('/').pop() || '').toLowerCase();
  let protectedSetting = keys.includes(tail) || contains(req.body);
  if (mongoose.isValidObjectId(tail))
    protectedSetting ||= keys.includes(
      (await mongoose.model('Setting').findById(tail).select('settingKey').lean())?.settingKey
    );
  if (protectedSetting)
    return res.status(403).json({
      success: false,
      message: 'Administrator access required for client security settings',
    });
  next();
};
