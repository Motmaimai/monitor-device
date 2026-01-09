const { app } = require("electron");
const fs = require("fs");
const path = require("path");
const pjson = require('../package.json');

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
  console.log('Save data : ', data);
  
  const configFile = getConfigPath();
  const old = readConfig();
  fs.writeFileSync(configFile, JSON.stringify({...old, ...data}, null, 2));
}

function init() {
  writeConfig({
    server: 'http://100.100.155.248:8000',
    version: pjson.version
  })
}

module.exports = { readConfig, writeConfig, init };
