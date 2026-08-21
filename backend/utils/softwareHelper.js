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
    .replace(/[^a-z0-9\s\-\_\.]/g, ' ') // Thay ký tự đặc biệt bằng khoảng trắng để tách từ tốt hơn
    .replace(/\s+/g, ' ');
}

/**
 * Hàm hỗ trợ escape các ký tự đặc biệt của regex
 */
function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Kiểm tra xem một từ khóa có nằm trong tên app dạng "Toàn vẹn từ" (Whole word) hay không
 * Tránh việc "git" match nhầm vào "digital"
 */
function isWholeWordMatch(text, keyword) {
  if (!text || !keyword) return false;
  
  // Tạo regex với word boundary (\b) để ép từ khóa phải là một từ độc lập hoặc cụm từ nguyên vẹn
  // Ví dụ: keyword "git" sẽ match "git", "git-scm", nhưng KHÔNG match "digital"
  try {
    const escapedKeyword = escapeRegExp(keyword);
    const regex = new RegExp(`\\b${escapedKeyword}\\b`, 'i');
    return regex.test(text);
  } catch (e) {
    return text.includes(keyword);
  }
}

/**
 * Tải danh sách phần mềm cần kiểm tra từ Database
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
 * Thuật toán so khớp thông minh dựa trên Word Boundary
 */
function matchSoftware(appName, softwareChecks) {
  if (!appName) return null;
  const normalizedApp = normalizeAppName(appName);

  for (const check of softwareChecks) {
    let isMatched = false;

    // 1. Kiểm tra Identify chính hoặc bất kỳ keyword nào theo chuẩn Whole Word
    const matchesIdentify = isWholeWordMatch(normalizedApp, check.normalizedIdentify);
    
    const matchesKeyword = check.normalizedKeywords.some(kw => 
      isWholeWordMatch(normalizedApp, kw)
    );

    if (matchesIdentify || matchesKeyword) {
      isMatched = true;

      // 2. Kiểm tra điều kiện EXCLUDES (Ngoại trừ)
      // Nếu app name chứa từ khóa ngoại trừ, hủy bỏ kết quả khớp
      for (const ex of check.normalizedExcludes) {
        if (ex && isWholeWordMatch(normalizedApp, ex)) {
          isMatched = false; 
          break;
        }
      }
    }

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