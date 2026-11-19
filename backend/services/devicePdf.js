const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const pug = require('pug');
const pdf = require('html-pdf');
const { buildDeviceReport } = require('../utils/deviceReport');
function renderDeviceHtml(device, generatedAt) {
  return pug.renderFile(path.join(__dirname, '../views/pdf/Device.pug'), {
    report: buildDeviceReport(device, generatedAt),
  });
}
function generateDevicePdf(device) {
  const html = renderDeviceHtml(device);
  return new Promise((resolve, reject) => {
    pdf
      .create(html, {
        filename: path.join(os.tmpdir(), `device-report-${randomUUID()}.pdf`),
        format: 'A4',
        orientation: 'portrait',
        border: { top: '12mm', right: '12mm', bottom: '16mm', left: '12mm' },
        timeout: 60000,
        renderDelay: 300,
        footer: {
          height: '10mm',
          contents:
            '<div style="font-family:Arial;font-size:8px;color:#64748b;border-top:1px solid #dce4ec;padding-top:5px">IT TRACKING · Tài liệu nội bộ <span style="float:right">Trang {{page}} / {{pages}}</span></div>',
        },
      })
      .toBuffer((error, buffer) => (error ? reject(error) : resolve(buffer)));
  });
}
module.exports = { renderDeviceHtml, generateDevicePdf };
