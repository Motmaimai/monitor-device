const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const pjson = require('../package.json');

function getConfigPath() {
  try {
  const folder = app.getPath("userData");
  return path.join(folder, "config.json");
  } catch (err) {
    return null;
  }
}

function readConfig() {
  try {
    const configFile = getConfigPath();
    if (!configFile) return {};

    if (!fs.existsSync(configFile)) {
      return {};
    }

    const raw = fs.readFileSync(configFile, "utf8");

    if (!raw) return {};

    return JSON.parse(raw);
  } catch (err) {
    return {}; // ⚠️ KHÔNG throw
  }
}

function writeConfig(data = {}) {
  try {
    const configFile = getConfigPath();
    if (!configFile) return false;

    const oldConfig = readConfig();

    const newConfig = {
      ...oldConfig,
      ...data,
      updatedAt: new Date().toISOString(),
    };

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

function init() {
  try {
    writeConfig({
      server: "http://100.100.155.248:8000",
      version: pjson.version,
    });
  } catch (err) {
    console.error("init config failed", err);
  }
}

module.exports = { readConfig, writeConfig, init };
