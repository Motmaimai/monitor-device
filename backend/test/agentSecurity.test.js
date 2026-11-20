const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function controller(secret = 'test-password') {
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(
      require.resolve('../controllers/coreControllers/agentSecurityController'),
      'utf8'
    ),
    {
      module,
      Buffer,
      require: (name) =>
        name === 'mongoose'
          ? {
              model: () => ({
                findOne: () => ({
                  select: () => ({ lean: async () => ({ settingValue: secret }) }),
                }),
              }),
            }
          : require(name),
    }
  );
  return async (body) => {
    let status = 200,
      response;
    const req = { ip: 'test-ip', body };
    await module.exports(req, {
      status(code) {
        status = code;
        return this;
      },
      json(value) {
        response = value;
      },
    });
    return { status, response, audit: req.auditContext };
  };
}
test('protected agent actions validate server password and never echo it', async () => {
  const run = controller();
  for (const operation of ['usb-enable', 'usb-disable']) {
    const result = await run({ password: 'test-password', operation });
    assert.equal(result.status, 200);
    assert.equal(result.response.result.allowed, true);
    assert.ok(!JSON.stringify(result).includes('test-password'));
  }
  assert.equal((await run({ password: 'wrong', operation: 'usb-disable' })).status, 403);
  assert.equal((await run({ password: '', operation: 'usb-enable' })).status, 400);
  assert.equal((await controller('')({ password: 'wrong', operation: 'usb-disable' })).status, 403);
  assert.equal((await controller(123456)({ password: '123456', operation: 'usb-disable' })).status, 200);
});
test('failed password checks are throttled', async () => {
  const run = controller();
  for (let i = 0; i < 10; i++)
    assert.equal((await run({ password: 'wrong', operation: 'usb-disable' })).status, 403);
  assert.equal((await run({ password: 'wrong', operation: 'usb-disable' })).status, 429);
});
test('non-admin users cannot read or change client security passwords', async () => {
  const middleware = require('../middlewares/agentSecuritySettings');
  let response,
    status,
    next = false;
  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(value) {
      response = value;
    },
  };
  await middleware({ admin: { role: 'readOnly' }, method: 'GET', path: '/list' }, res, () => {
    next = true;
  });
  res.json({ result: [{ settingKey: 'client_password', settingValue: 'test-password' }] });
  assert.ok(next);
  assert.ok(!JSON.stringify(response).includes('test-password'));
  await middleware(
    {
      admin: { role: 'readOnly' },
      method: 'PATCH',
      path: '/updateManySetting',
      body: { settings: [{ settingKey: 'CLIENT_PASSWORD', settingValue: 'replacement' }] },
    },
    res,
    () => {}
  );
  assert.equal(status, 403);
  status = undefined;
  await middleware(
    {
      admin: { role: 'readOnly' },
      method: 'PATCH',
      path: '/updateBySettingKey/%63lient_password',
      body: { settingValue: 'replacement' },
    },
    res,
    () => {}
  );
  assert.equal(status, 403);
});
