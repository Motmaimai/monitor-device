const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDeviceReport } = require('../utils/deviceReport');
const { renderDeviceHtml, generateDevicePdf } = require('../services/devicePdf');
const { device } = require('../scripts/preview-device-pdf');
test('report includes all software aliases and hardware sections without leaking credentials', () => {
  const input = {
    ...device,
    windowsKey: { ...device.windowsKey, productkey: 'SECRET-PRODUCT-KEY' },
    password: 'SECRET-PASSWORD',
  };
  const report = buildDeviceReport(input);
  assert.equal(report.softwareCount, 75);
  assert.equal(
    report.sections.find((section) => section.title === 'Phần mềm đã cài đặt').rows.length,
    75
  );
  const html = renderDeviceHtml(input);
  assert.ok(html.includes('minh họa 075'));
  assert.ok(html.includes('Nguyễn Văn An'));
  assert.ok(!html.includes('SECRET-PRODUCT-KEY'));
  assert.ok(!html.includes('SECRET-PASSWORD'));
  assert.ok(html.includes('<thead>'));
  assert.ok(html.includes('Chế độ khởi động'));
});
test('missing inventory stays explicit and zero values are retained', () => {
  const report = buildDeviceReport({
    _id: 'example',
    mem: { total: 0 },
    program: null,
    networkInterfaces: {},
    graphics: null,
  });
  assert.equal(report.ram, '0.00 GB');
  assert.equal(report.softwareCount, 0);
  assert.ok(renderDeviceHtml({ _id: 'example' }).includes('Không có dữ liệu'));
});
test('untrusted inventory is escaped rather than executed', () => {
  const html = renderDeviceHtml({
    ...device,
    osInfo: { hostname: '<script>alert(1)</script>' },
    program: [
      { DisplayName: '<img src="http://example.com">', DisplayVersion: '1', Publisher: 'Example' },
    ],
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src='));
  assert.ok(html.includes('&lt;script&gt;'));
});
test('PDF renderer returns an actual PDF buffer without shared public files', async () => {
  const buffers = await Promise.all([
    generateDevicePdf(device),
    generateDevicePdf({ _id: 'empty' }),
  ]);
  for (const buffer of buffers) {
    assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
    assert.ok(buffer.length > 10000);
  }
});
test('device download streams the fresh PDF with the existing filename contract', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const source = fs.readFileSync(
    require.resolve('../handlers/downloadHandler/downloadPdf'),
    'utf8'
  );
  const module = { exports: {} },
    headers = {};
  const payload = Buffer.from('%PDF-fixture');
  vm.runInNewContext(source, {
    module,
    console,
    require(name) {
      if (name === 'mongoose')
        return {
          Types: {
            ObjectId: class {
              constructor(id) {
                this.id = id;
              }
            },
          },
          models: { Device: {} },
          model: () => ({ findById: () => ({ exec: async () => device }) }),
        };
      if (name.includes('devicePdf')) return { generateDevicePdf: async () => payload };
      return {
        generatePdf() {
          throw new Error('Unexpected legacy PDF generation');
        },
      };
    },
  });
  let received;
  await module.exports(
    {},
    {
      set(key, value) {
        headers[key] = value;
      },
      send(value) {
        received = value;
      },
    },
    { directory: 'device', id: device._id }
  );
  assert.equal(headers['Content-Type'], 'application/pdf');
  assert.equal(headers['Content-Disposition'], `attachment; filename="device-${device._id}.pdf"`);
  assert.equal(received, payload);
});
