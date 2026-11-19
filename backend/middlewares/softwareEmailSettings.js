const mongoose = require('mongoose');
const { KEYS } = require('../utils/softwareEmail');
function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  if (typeof value.toHexString === 'function' || Buffer.isBuffer(value)) return value;
  if (typeof value.toObject === 'function') value = value.toObject();
  if (value.settingKey === 'smtp_pass')
    return { ...value, settingValue: '', hasPassword: Boolean(value.settingValue) };
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, key === 'smtp_pass' ? '' : sanitize(item)])
  );
}
module.exports = async (req, res, next) => {
  const json = res.json.bind(res);
  res.json = (value) => json(sanitize(value));
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const tail = decodeURIComponent(req.path.split('/').pop() || '');
  function containsProtected(value) {
    if (!value || typeof value !== 'object') return false;
    return (
      KEYS.includes(value.settingKey?.toLowerCase?.()) ||
      Object.entries(value).some(
        ([key, item]) => KEYS.includes(key.toLowerCase()) || containsProtected(item)
      )
    );
  }
  let protectedKey = KEYS.includes(tail.toLowerCase()) || containsProtected(req.body);
  if (mongoose.isValidObjectId(tail)) {
    const row = await mongoose.model('Setting').findById(tail).select('settingKey').lean();
    protectedKey ||= KEYS.includes(row?.settingKey);
  }
  if (protectedKey || JSON.stringify(req.body || {}).includes('smtp_pass'))
    return res
      .status(403)
      .json({ success: false, message: 'Use the protected email settings endpoint' });
  next();
};
module.exports.sanitize = sanitize;
