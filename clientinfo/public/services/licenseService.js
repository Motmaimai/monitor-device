const { exec, execSync, spawnSync, spawn } = require('child_process');

const parseSlmgrOutput = (text) =>
  text.split(/\r?\n/).reduce((a, l) => {
    const m = l.match(/^([^:]+):\s*(.*)$/);
    if (m) a[m[1].trim()] = m[2].trim();
    return a;
  }, {});


const getSlmgrInfo = () => {
  try {
    return parseSlmgrOutput(
      execSync('cscript //nologo C:\\Windows\\System32\\slmgr.vbs /dlv', { encoding: 'utf8' })
    );
  } catch {
    return null;
  }
};


const cleanSlmgrJson = (raw) => {
  if (!raw) return {};
  const map = {
    'Software licensing service version': 'serviceVersion',
    Name: 'name',
    Description: 'description',
    'Partial Product Key': 'keyLast5',
    'License Status': 'licenseStatus'
  };

  return Object.entries(raw).reduce((a, [k, v]) => {
    const key = map[k] || k.toLowerCase().replace(/\W+/g, '_');
    a[key] = v;
    return a;
  }, {});
};


module.exports = {
  getSlmgrInfo,
  cleanSlmgrJson
};