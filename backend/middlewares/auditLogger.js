const { sanitizeObject } = require('@/helpers');

const getClientIp = (req) => {
  let ip =
    req.headers['x-forwarded-for']?.split(',')[0] ||
    req.headers['x-real-ip'] ||
    req.socket.remoteAddress;

  // Normalize IPv6-mapped IPv4
  if (ip && ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '');
  }

  return ip;
};

module.exports = function auditLogger(options = {}) {
  return (req, res, next) => {
    const startTime = Date.now();

    // Hook sau khi response trả về
    res.on('finish', () => {
      const durationMs = Date.now() - startTime;

      const logData = {
        timestamp: new Date().toISOString(),

        // User info (gắn từ auth middleware trước đó)
        user: req.admin
          ? {
              id: req.admin.id,
              name: req.admin.name,
              username: req.admin.username,
              role: req.admin.role,
            }
          : null,

        request: {
          method: req.method,
          path: req.originalUrl,
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'],

          params: sanitizeObject(req.params),
          query: sanitizeObject(req.query),
          body: sanitizeObject(req.body),
        },

        response: {
          statusCode: res.statusCode,
          durationMs,
        },
      };

      // 1️⃣ Log ra console (dev)
      if (options.console !== false) {
        // console.log('[AUDIT]', JSON.stringify(logData));
      }

      // 2️⃣ Gửi sang DB / queue / file
      if (options.onLog) {
        options.onLog(logData);
      }
    });

    next();
  };
};
