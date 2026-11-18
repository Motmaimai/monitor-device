const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const mongoose = require('mongoose');
const { compareVersions, matchSoftware } = require('../../utils/softwareMatcher');
const { scheduleSoftwareReevaluation } = require('../../services/softwareReevaluation');
const methods = createCRUDController('SoftwareCheck');
methods.preview = async (req, res) => {
  if (!req.body?.program || typeof req.body.program !== 'object' || Array.isArray(req.body.program) ||
      !req.body.rule || typeof req.body.rule !== 'object' || Array.isArray(req.body.rule)) {
    return res.status(400).json({ success: false, message: 'A software inventory object and rule are required' });
  }
  const rule = new (mongoose.model('SoftwareCheck'))(req.body.rule);
  const error = rule.validateSync();
  if (error || (rule.versionMin && rule.versionMax && (compareVersions(rule.versionMin, rule.versionMax) ?? 1) > 0)) {
    return res.status(400).json({ success: false, message: error?.message || 'Invalid version range' });
  }
  const matched = matchSoftware(req.body.program, [rule]);
  return res.status(200).json({ success: true, result: { matched: !!matched, match: matched?.match || null } });
};

for (const action of ['create', 'update', 'delete', 'deleteList']) {
  const handler = methods[action];
  methods[action] = async (req, res) => {
    if (action === 'create' || action === 'update') {
      // Accept form fields, not MongoDB update operators that bypass rule validation.
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body) ||
          Object.keys(req.body).some((k) => k.startsWith('$') || k.includes('.'))) {
        return res.status(400).json({ success: false, message: 'Invalid software rule' });
      }
      const old = action === 'update' ? await mongoose.model('SoftwareCheck').findById(req.params.id).lean() : {};
      const rule = { ...old, ...req.body };
      if (rule.versionMin && rule.versionMax && (compareVersions(rule.versionMin, rule.versionMax) ?? 1) > 0) {
        return res.status(400).json({ success: false, message: 'Minimum version must not exceed maximum version' });
      }
    }
    const json = res.json.bind(res);
    res.json = (body) => {
      if (body?.success) scheduleSoftwareReevaluation();
      return json(body);
    };
    return handler(req, res);
  };
}
module.exports = methods;
