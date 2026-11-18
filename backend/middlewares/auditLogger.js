const { randomUUID } = require('node:crypto');
const { eventFor } = require('../utils/auditEvent');
module.exports = function auditLogger(options = {}) {
  return (req, res, next) => {
    const start = Date.now();
    req.auditRequestId = randomUUID();
    res.setHeader('X-Request-Id', req.auditRequestId);
    let body,
      recorded = false;
    const json = res.json;
    res.json = function (data) {
      body = { success: data?.success };
      if (/\/login$/.test(String(req.path || req.url).split('?')[0]) && data?.success) {
        const actor = data.result || {};
        body.result = {
          _id: actor._id,
          username: actor.username,
          name: actor.name,
          role: actor.role,
        };
      }
      return json.call(this, data);
    };
    const record = (aborted) => {
      if (recorded) return;
      recorded = true;
      const event = eventFor(req, res, start, body, aborted);
      if (event && options.onLog)
        Promise.resolve()
          .then(() => options.onLog(event))
          .catch((error) => {
            console.error(
              '[AUDIT] Event persistence failed',
              event.eventId,
              error.code || error.message
            );
          });
    };
    res.once('finish', () => record(false));
    res.once('close', () => {
      if (!res.writableFinished) record(true);
    });
    next();
  };
};
