const mongoose = require('mongoose');
const { timingSafeEqual } = require('node:crypto');
const attempts = new Map();

module.exports = {
  verify: async (req, res) => {
    const { password, operation } = req.body || {};
    if (
        !['usb-enable', 'usb-disable'].includes(operation) ||
        typeof password !== 'string' ||
        !password ||
      password.length > 256
    )
      return res.status(400).json({ success: false, message: 'Invalid security request' });
    const key = req.ip;
    const now = Date.now(),
      previous = attempts.get(key);
    const record = previous && previous.until > now ? previous : { count: 0, until: now + 60000 };
    if (++record.count > 10)
      return res.status(429).json({ success: false, message: 'Too many attempts. Try again later.' });
    if (attempts.size > 10000)
      for (const [id, item] of attempts) if (item.until < now) attempts.delete(id);
    attempts.set(key, record);
    const setting = await mongoose
      .model('Setting')
      .findOne({ settingKey: 'client_password', removed: false, enabled: true })
      .select('settingValue')
      .lean();
    const value = setting?.settingValue;
    const expected = typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
    const a = Buffer.from(password),
      b = Buffer.from(expected);
    const allowed = Boolean(b.length && a.length === b.length && timingSafeEqual(a, b));
    req.auditContext = {
      action: 'agent.security.verify',
      resource: { type: 'AgentSecurity' },
      summary: allowed ? 'Authorized protected agent operation' : 'Denied protected agent operation',
      metadata: { operation },
    };
    return res
      .status(allowed ? 200 : 403)
      .json({
        success: allowed,
        result: allowed ? { allowed: true, operation } : null,
        message: allowed ? 'Authorized' : 'Password incorrect or not configured',
      });
  }
}