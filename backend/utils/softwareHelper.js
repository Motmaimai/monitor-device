const mongoose = require('mongoose');
const SoftwareCheck = mongoose.model('SoftwareCheck');

/**
 * Chuẩn hóa tên phần mềm (xóa version, khoảng trắng thừa, ký tự đặc biệt)
 */
function normalizeAppName(name = '') {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s*v?\d+(\.\d+)*$/, '')
    .replace(/\s+\(.*\)$/, '')
    .replace(/[^a-z0-9\s\-\_\.]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Tải danh sách phần mềm cần kiểm tra từ Database và chuẩn hóa trước các trường
 */
async function loadSoftwareChecks() {
  const checks = await SoftwareCheck.find({
    removed: false,
    isCheck: true,
  }).lean();

  return checks.map((c) => ({
    ...c,
    normalizedIdentify: normalizeAppName(c.identify),
    normalizedKeywords: (c.keywords || []).map(k => normalizeAppName(k.tag)).filter(Boolean),
    normalizedExcludes: (c.excludes || []).map(e => normalizeAppName(e.tag)).filter(Boolean),
  }));
}

/**
 * Thuật toán so khớp thông minh: Hỗ trợ Identify chính, Keywords phụ và Excludes ngoại trừ
 */
function matchSoftware(appName, softwareChecks) {
  if (!appName) return null;
  const normalizedApp = normalizeAppName(appName);

  for (const check of softwareChecks) {
    let isMatched = false;

    // 1. Kiểm tra xem app có khớp với identify chính hoặc bất kỳ keyword nào không
    const matchesIdentify = normalizedApp.includes(check.normalizedIdentify) || 
                            check.normalizedIdentify.includes(normalizedApp);
                            
    const matchesKeyword = check.normalizedKeywords.some(kw => 
      normalizedApp.includes(kw) || kw.includes(normalizedApp)
    );

    if (matchesIdentify || matchesKeyword) {
      isMatched = true;

      // 2. Nếu đã khớp, kiểm tra tiếp điều kiện EXCLUDES (Ngoại trừ)
      // Nếu app name chứa bất kỳ từ khóa ngoại trừ nào -> Hủy bỏ kết quả khớp
      for (const ex of check.normalizedExcludes) {
        if (ex && normalizedApp.includes(ex)) {
          isMatched = false; 
          break;
        }
      }
    }

    // Nếu thỏa mãn khớp và không bị ngoại trừ, trả về rule vi phạm này
    if (isMatched) {
      return check;
    }
  }
  return null;
}

module.exports = {
  normalizeAppName,
  loadSoftwareChecks,
  matchSoftware,
};