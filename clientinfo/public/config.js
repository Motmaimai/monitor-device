const { app } = require("electron");
const fs = require("fs");
const path = require("path");

function getConfigPath() {
  const folder = app.getPath("userData");
  return path.join(folder, "config.json");
}

function readConfig() {
  const configFile = getConfigPath();
  if (!fs.existsSync(configFile)) {
    return {};
  }
  return JSON.parse(fs.readFileSync(configFile, "utf8"));
}

function writeConfig(data) {
  const configFile = getConfigPath();
  fs.writeFileSync(configFile, JSON.stringify(data, null, 2));
}

module.exports = { readConfig, writeConfig };
