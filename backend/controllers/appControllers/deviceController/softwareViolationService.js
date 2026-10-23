const {
  loadSoftwareChecks,
  computeDeviceViolations,
  annotateViolations,
} = require('@/utils/softwareHelper');

/**
 * Tính danh sách vi phạm phần mềm của một thiết bị, kèm trạng thái bản quyền.
 *
 * @param {object} device - document thiết bị (cần có `program` và `licensedSoftware`)
 * @returns {Promise<{ violations: Array, hasUnlicensed: boolean }>}
 *   violations: [{ appName, identify, levelViolation, isLicensed, license }]
 *   hasUnlicensed: còn vi phạm nào CHƯA được cấp bản quyền hay không (dùng để
 *   cập nhật cờ softwareInfringement của thiết bị).
 */
async function getAnnotatedViolations(device) {
  const softwareChecks = await loadSoftwareChecks();
  const raw = computeDeviceViolations(device.program, softwareChecks);
  const violations = annotateViolations(raw, device.licensedSoftware || []);
  const hasUnlicensed = violations.some((v) => !v.isLicensed);
  return { violations, hasUnlicensed };
}

module.exports = { getAnnotatedViolations };
