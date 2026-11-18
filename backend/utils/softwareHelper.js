const mongoose = require('mongoose');
const matcher = require('./softwareMatcher');

async function loadSoftwareChecks() {
  const checks = await mongoose.model('SoftwareCheck').find({ removed: false, isCheck: true }).lean();
  return checks.map(matcher.prepareSoftwareCheck);
}

module.exports = { ...matcher, loadSoftwareChecks };
