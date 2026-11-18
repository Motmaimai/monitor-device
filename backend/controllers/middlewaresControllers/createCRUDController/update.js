const { validateSettingEntries } = require('../../../utils/backupSchedule');
const { fields, snapshot, changes } = require('../../../utils/auditEvent');
const update = async (Model, req, res) => {
  try {
    if (Model.modelName === 'Setting') {
      if (Object.keys(req.body || {}).some(key => key.startsWith('$') || key.includes('.'))) return res.status(400).json({ success: false, message: 'Setting updates must use plain fields' });
      const current = await Model.findOne({ _id: req.params.id }).lean();
      validateSettingEntries(req, [{ settingKey: current?.settingKey, settingValue: req.body?.settingValue ?? current?.settingValue }, { settingKey: req.body?.settingKey, settingValue: req.body?.settingValue }]);
    }
    const tracked = !!fields[Model.modelName];
    const before = tracked
      ? await Model.findOne({ _id: req.params.id, removed: false }).lean()
      : null;
    const filter = { _id: req.params.id, removed: false };
    if (before)
      filter.$and = fields[Model.modelName].map((key) => ({
        [key]: before[key] === undefined ? { $exists: false } : { $eq: before[key] },
      }));
    // Find document by id and updates with the required fields
    const result = await Model.findOneAndUpdate(filter, req.body, {
      new: true, // return the new result instead of the old one
      runValidators: true,
    }).exec();
    if (!result) {
      return res.status(before ? 409 : 404).json({
        success: false,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      if (fields[Model.modelName])
        req.auditContext = {
          action: Model.modelName.toLowerCase() + '.update',
          resource: {
            type: Model.modelName,
            id: String(result._id),
            label: result.name || result.title || result.identify,
          },
          changes: changes(snapshot(Model.modelName, before), snapshot(Model.modelName, result)),
          metadata: { evidence: 'allowlisted fields; compare-and-set on update/delete' },
        };

      return res.status(200).json({
        success: true,
        result,
        message: 'we update this document by this id: ' + req.params.id,
      });
    }
  } catch (error) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    // If error is thrown by Mongoose due to required validations
    if (error.name == 'ValidationError') {
      return res.status(400).json({
        success: false,
        result: null,
        message: 'Required fields are not supplied',
        error: error,
      });
    } else {
      // Server Error
      return res.status(500).json({
        success: false,
        result: null,
        message: error.message,
        error: error,
      });
    }
  }
};

module.exports = update;
