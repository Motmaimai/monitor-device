const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const pjson = require('../package.json');

const getConfigPath = () => {
  try {
  const folder = app.getPath("userData");
  return path.join(folder, "config.json");
  } catch (err) {
    console.error("getConfigPath error:", err);
    return null;
  }
}

const readConfig = () => {
  try {
    const configFile = getConfigPath();
    if (!configFile) return null;

    if (!fs.existsSync(configFile)) {
      return {};
    }

    const raw = fs.readFileSync(configFile, "utf8");

    if (!raw) return {};

    return JSON.parse(raw);
  } catch (err) {
    console.error("❌ Read config error:", err);
    return null;
  }
}

const writeConfig = (data = {}) => {
  try {
    const configFile = getConfigPath();
    if (!configFile) return false;

    const oldConfig = readConfig();

    // ❗ Nếu đọc lỗi → không ghi đè
    if (oldConfig === null) {
      console.error("❌ Skip writeConfig vì readConfig lỗi");
      return false;
    }

    const newConfig = {
      ...oldConfig,
      ...data,
      updatedAt: new Date().toISOString(),
    };

    // backup trước khi ghi
    if (fs.existsSync(configFile)) {
      try {
        fs.copyFileSync(configFile, configFile + ".bak");
      } catch (e) {
        console.warn("⚠️ Backup config failed:", e);
      }
    }

    // ✅ ghi file an toàn (atomic write)
    const tempFile = configFile + ".tmp";

    fs.writeFileSync(
      tempFile,
      JSON.stringify(newConfig, null, 2),
      "utf8"
    );

    fs.renameSync(tempFile, configFile);

    return true;
  } catch (err) {
    return false;
  }
}

// Khởi tạo config (KHÔNG overwrite)
const init = () => {
  try {
    const current = readConfig();

    // nếu đọc lỗi → không làm gì
    if (current === null) {
      console.error("❌ Init skipped vì readConfig lỗi");
      return;
    }

    // nếu chưa có file → tạo mới với default
    if (Object.keys(current).length === 0) {
      writeConfig({
        server: "http://100.100.155.248:8000",
        version: pjson.version,
      });
      return;
    }

    // nếu thiếu server → bổ sung
    if (!current.server) {
      writeConfig({
        server: "http://100.100.155.248:8000",
      });
    }

    // update version nếu khác (KHÔNG đụng config khác)
    if (current.version !== pjson.version) {
      writeConfig({
        version: pjson.version,
      });
    }
  } catch (err) {
    console.error("❌ init config failed:", err);
  }
}

module.exports = { readConfig, writeConfig, init };
