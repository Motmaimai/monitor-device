const crypto = require('node:crypto');
const Joi = require('joi');
const KEYS = [
  'smtp_host',
  'smtp_port',
  'smtp_user',
  'smtp_pass',
  'smtp_security',
  'recipient_emails',
  'alert_email_enabled',
  'alert_email_types',
  'alert_email_severities',
  'alert_email_brand',
  'alert_email_dashboard_url',
];
const DEFAULTS = {
  smtp_host: '',
  smtp_port: 587,
  smtp_user: '',
  smtp_pass: '',
  smtp_security: 'starttls',
  recipient_emails: '',
  alert_email_enabled: false,
  alert_email_types: { software: true },
  alert_email_severities: ['CRITICAL', 'WARNING', 'INFO'],
  alert_email_brand: 'IT Tracking Tool',
  alert_email_dashboard_url: '',
};
const emailRule = Joi.string()
  .email({ tlds: { allow: false } })
  .max(254);
const schema = Joi.object({
  smtp_host: Joi.string().hostname().allow('').max(253).required(),
  smtp_port: Joi.number().integer().min(1).max(65535).required(),
  smtp_user: emailRule.allow('').required(),
  smtp_pass: Joi.string().allow('').max(1000).default(''),
  smtp_security: Joi.string().valid('auto', 'starttls', 'tls').required(),
  recipient_emails: Joi.string().allow('').max(20000).required(),
  alert_email_enabled: Joi.boolean().required(),
  alert_email_types: Joi.object({ software: Joi.boolean().required() }).required(),
  alert_email_severities: Joi.array()
    .items(Joi.string().valid('CRITICAL', 'WARNING', 'INFO'))
    .unique()
    .min(1)
    .required(),
  alert_email_brand: Joi.string()
    .trim()
    .max(80)
    .pattern(/^[^\r\n]+$/)
    .required(),
  alert_email_dashboard_url: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .allow('')
    .max(1000)
    .required(),
});
function recipients(value) {
  if (typeof value !== 'string') return [];
  return [
    ...new Set(
      value
        .split(/[,;\n]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
}
function validate(input, stored = {}) {
  const { value, error } = schema.validate(input, { convert: false });
  if (error)
    throw Object.assign(new Error('Cấu hình không hợp lệ: ' + error.details[0].path.join('.')), {
      status: 400,
    });
  const addresses = recipients(value.recipient_emails);
  if (addresses.length > 100 || addresses.some((address) => emailRule.validate(address).error))
    throw Object.assign(new Error('Danh sách người nhận không hợp lệ (tối đa 100 email).'), {
      status: 400,
    });
  value.recipient_emails = addresses.join(', ');
  if (value.alert_email_dashboard_url) {
    const url = new URL(value.alert_email_dashboard_url);
    if (url.username || url.password || url.search || url.hash)
      throw Object.assign(new Error('Dashboard URL không được chứa tài khoản, query hoặc hash.'), {
        status: 400,
      });
  }
  if (
    value.alert_email_enabled &&
    (!value.smtp_host ||
      !value.smtp_user ||
      !(value.smtp_pass || stored.smtp_pass) ||
      !addresses.length)
  )
    throw Object.assign(new Error('Lưu đủ SMTP, mật khẩu và người nhận trước khi bật cảnh báo.'), {
      status: 400,
    });
  value.smtp_pass = value.smtp_pass || stored.smtp_pass || '';
  return value;
}
function severity(finding) {
  return ['critical', 'high_rick'].includes(finding.levelViolation)
    ? 'CRITICAL'
    : ['medium_rick', 'low_rick'].includes(finding.levelViolation)
    ? 'WARNING'
    : 'INFO';
}
function eligible(config, findings) {
  return config.alert_email_enabled === true && config.alert_email_types?.software === true
    ? (Array.isArray(findings) ? findings : []).filter(
        (f) =>
          f &&
          !f.isLicensed &&
          Array.isArray(config.alert_email_severities) &&
          config.alert_email_severities.includes(severity(f))
      )
    : [];
}
function findingKey(f) {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        f.softwareCheckId || f.identify,
        f.appName,
        f.match?.evidence?.identifier || '',
        f.match?.evidence?.publisher || '',
        f.match?.evidence?.version || '',
        f.levelViolation,
      ])
    )
    .digest('hex');
}
const id = (value) => (value?._id ? String(value._id) : value ? String(value) : '');
function payloadFor(device, findings, detectedAt = new Date()) {
  const nic =
    device.networkInterfaces?.find((n) => n.default && n.ip4) ||
    device.networkInterfaces?.find((n) => n.ip4 && !n.internal);
  return {
    deviceId: id(device),
    hostname: String(device.osInfo?.hostname || '').slice(0, 200),
    username: String(device.info?.username || '').slice(0, 200),
    factoryId: id(device.info?.factory),
    partId: id(device.info?.part),
    ip4: String(nic?.ip4 || ''),
    mac: String(device.primaryMac || nic?.mac || ''),
    detectedAt,
    newCount: findings.length,
    totalCount: (device.infringingSoftware || []).filter((f) => !f.isLicensed).length,
    findingKeys: findings.map(findingKey),
    findings: findings
      .slice(0, 30)
      .map((f) => ({
        key: findingKey(f),
        identify: String(f.identify || '').slice(0, 256),
        name: String(f.detectedName || f.appName || '').slice(0, 512),
        publisher: String(f.match?.evidence?.publisher || '').slice(0, 256),
        version: String(f.match?.evidence?.version || '').slice(0, 100),
        level: severity(f),
        ruleId: f.softwareCheckId || '',
      })),
  };
}
const escape = (value) =>
  String(value ?? '—').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
function render(payload, config) {
  const brand = config.alert_email_brand || DEFAULTS.alert_email_brand;
  const date = (value) =>
    new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false });
  const subject = `[SOFTWARE CHECK] ${payload.hostname || payload.ip4 || payload.deviceId} · ${
    payload.newCount
  } phần mềm cần kiểm tra`
    .replace(/[\r\n]/g, ' ')
    .slice(0, 220);
  const rows = [
    ['Thiết bị', payload.hostname],
    ['Người sử dụng', payload.username],
    ['Nhà máy', payload.factoryName || payload.factoryId],
    ['Bộ phận', payload.partName || payload.partId],
    ['IPv4', payload.ip4],
    ['MAC', payload.mac],
    ['Device ID', payload.deviceId],
    ['Phát hiện', date(payload.detectedAt)],
    ['Phát hiện mới còn hiệu lực', payload.newCount],
    ['Tổng phần mềm chưa có ngoại lệ bản quyền', payload.totalCount],
  ];
  const href = config.alert_email_dashboard_url
    ? `${config.alert_email_dashboard_url.replace(/\/$/, '')}/device/history/${encodeURIComponent(
        payload.deviceId
      )}`
    : '';
  const text = `${brand}\nCẢNH BÁO SOFTWARE CHECK\n\n${rows
    .map(([key, value]) => `${key}: ${value || '—'}`)
    .join('\n')}\n\n${payload.findings
    .map(
      (f) =>
        `${f.name} | Quy tắc: ${f.identify} | ${f.level} | ${f.publisher || '—'} | ${
          f.version || '—'
        }`
    )
    .join('\n')}\n${
    payload.newCount > payload.findings.length
      ? `Hiển thị ${payload.findings.length}/${payload.newCount} phát hiện.\n`
      : ''
  }\n${href}\nKết quả dựa trên danh sách SoftwareCheck và dữ liệu agent. Đối chiếu giấy phép trước khi xử lý.`;
  const html = `<div style="background:#f1f5f9;padding:24px;font-family:Segoe UI,Arial,sans-serif;color:#172b4d"><div style="max-width:720px;margin:auto;background:#fff;border:1px solid #dbe3ee;border-radius:10px;overflow:hidden"><div style="background:#0f172a;color:#fff;padding:24px"><div style="font-size:12px;letter-spacing:1px">${escape(
    brand
  )}</div><h2 style="font-size:21px;margin:10px 0 0">Phần mềm trong danh sách kiểm soát</h2></div><div style="padding:24px"><p style="color:#b45309">Phát hiện phần mềm chưa có ngoại lệ bản quyền được duyệt trên hệ thống.</p><table style="width:100%;border-collapse:collapse;font-size:13px">${rows
    .map(
      ([key, value]) =>
        `<tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;width:42%">${escape(
          key
        )}</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;overflow-wrap:anywhere">${escape(
          value || '—'
        )}</td></tr>`
    )
    .join(
      ''
    )}</table><h3 style="font-size:15px;margin-top:24px">Danh sách phát hiện</h3>${payload.findings
    .map(
      (f) =>
        `<div style="border:1px solid #e2e8f0;border-left:3px solid #f59e0b;border-radius:6px;padding:12px;margin-bottom:10px;overflow-wrap:anywhere"><strong>${escape(
          f.name
        )}</strong><div style="font-size:12px;color:#64748b;margin-top:6px">Quy tắc: ${escape(
          f.identify
        )} · ${escape(f.level)}<br>Nhà phát hành: ${escape(
          f.publisher || '—'
        )} · Phiên bản: ${escape(f.version || '—')}</div></div>`
    )
    .join('')}${
    payload.newCount > payload.findings.length
      ? `<p>Hiển thị ${payload.findings.length}/${payload.newCount} phát hiện. Xem đầy đủ trên hệ thống.</p>`
      : ''
  }${
    href
      ? `<p><a style="display:inline-block;background:#2563eb;color:#fff;padding:11px 16px;border-radius:5px;text-decoration:none" href="${escape(
          href
        )}">Mở lịch sử thiết bị</a></p>`
      : ''
  }<p style="font-size:12px;line-height:1.6;color:#64748b">Kết quả dựa trên danh sách SoftwareCheck và dữ liệu agent. Đối chiếu giấy phép trước khi xử lý.</p></div></div></div>`;
  return { subject, text, html };
}
module.exports = {
  KEYS,
  DEFAULTS,
  schema,
  recipients,
  validate,
  eligible,
  findingKey,
  payloadFor,
  render,
};
