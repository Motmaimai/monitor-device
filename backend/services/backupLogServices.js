const { getLastMonthRange } = require('@/helpers');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const mongoose = require('mongoose');
const DeviceHistory = mongoose.model('DeviceHistory');
const AuditLog = mongoose.model('AuditLog');

async function backupDeviceHistoryLastMonthLogs() {
  const { start, end } = getLastMonthRange();

  const dir = path.resolve('backup');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);

  const fileName = `logs-device-history-${start.getFullYear()}-${start.getMonth() + 1}.json.gz`;
  const filePath = path.join(dir, fileName);

  const gzip = zlib.createGzip();
  const out = fs.createWriteStream(filePath);
  gzip.pipe(out);

  const cursor = DeviceHistory.find({
    created: { $gte: start, $lt: end },
  })
    .lean()
    .cursor({ batchSize: 500 });

  gzip.write('[\n');

  let first = true;
  let count = 0;

  for await (const doc of cursor) {
    if (!first) gzip.write(',\n');
    first = false;
    gzip.write(JSON.stringify(doc));
    count++;
  }

  gzip.write('\n]');
  gzip.end();

  await new Promise((resolve) => out.on('finish', resolve));

  console.log(`📦 Backup xong ${count} log → ${fileName}`);

  return { filePath, count };
}

async function backupAuditLogLastMonthLogs() {
  const { start, end } = getLastMonthRange();

  const dir = path.resolve('backup');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);

  const fileName = `logs-audit-log-${start.getFullYear()}-${start.getMonth() + 1}.json.gz`;
  const filePath = path.join(dir, fileName);

  const gzip = zlib.createGzip();
  const out = fs.createWriteStream(filePath);
  gzip.pipe(out);

  const cursor = DeviceHistory.find({
    created: { $gte: start, $lt: end },
  })
    .lean()
    .cursor({ batchSize: 500 });

  gzip.write('[\n');

  let first = true;
  let count = 0;

  for await (const doc of cursor) {
    if (!first) gzip.write(',\n');
    first = false;
    gzip.write(JSON.stringify(doc));
    count++;
  }

  gzip.write('\n]');
  gzip.end();

  await new Promise((resolve) => out.on('finish', resolve));

  console.log(`📦 Backup xong ${count} log → ${fileName}`);

  return { filePath, count };
}

module.exports = { backupDeviceHistoryLastMonthLogs, backupAuditLogLastMonthLogs };
