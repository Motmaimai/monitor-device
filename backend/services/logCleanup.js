const { getLastMonthRange } = require('@/helpers');
const mongoose = require('mongoose');
const DeviceHistory = mongoose.model('DeviceHistory');

async function deleteDeviceHistoryLastMonthLogs() {
  const { start, end } = getLastMonthRange();

  const res = await DeviceHistory.deleteMany({
    created: { $gte: start, $lt: end },
  });

  console.log(`🗑️ Đã xoá ${res.deletedCount} log`);
  return res.deletedCount;
}

async function deleteAuditLogLastMonthLogs() {
  const { start, end } = getLastMonthRange();

  const res = await DeviceHistory.deleteMany({
    created: { $gte: start, $lt: end },
  });

  console.log(`🗑️ Đã xoá ${res.deletedCount} log`);
  return res.deletedCount;
}

module.exports = { deleteDeviceHistoryLastMonthLogs, deleteAuditLogLastMonthLogs };
