const { validateSettingEntries } = require('../../../utils/backupSchedule');
const { fields, snapshot, changes } = require('../../../utils/auditEvent');
const create = async (Model, req, res) => {
  try {
    if (Model.modelName === 'Setting') {
      const current = null;
      validateSettingEntries(req, [{ settingKey: current?.settingKey, settingValue: req.body?.settingValue ?? current?.settingValue }, { settingKey: req.body?.settingKey, settingValue: req.body?.settingValue }]);
    }
    // Creating a new document in the collection

    const result = await new Model(req.body).save();

    // Returning successfull response
    if (fields[Model.modelName])
      req.auditContext = {
        action: Model.modelName.toLowerCase() + '.create',
        resource: {
          type: Model.modelName,
          id: String(result._id),
          label: result.name || result.title || result.identify,
        },
        changes: changes(null, snapshot(Model.modelName, result)),
        metadata: { evidence: 'allowlisted fields; compare-and-set on update/delete' },
      };

    return res.status(200).json({
      success: true,
      result,
      message: 'Successfully Created the document in Model ',
    });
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

module.exports = create;
