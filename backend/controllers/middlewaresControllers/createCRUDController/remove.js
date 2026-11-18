const { fields, snapshot, changes } = require('../../../utils/auditEvent');
const remove = async (Model, req, res) => {
  try {
    const tracked = !!fields[Model.modelName];
    const before = tracked
      ? await Model.findOne({ _id: req.params.id, removed: false }).lean()
      : null;
    const filter = { _id: req.params.id, removed: false };
    if (before)
      filter.$and = fields[Model.modelName].map((key) => ({
        [key]: before[key] === undefined ? { $exists: false } : { $eq: before[key] },
      }));
    // Find the document by id and delete it
    let updates = {
      removed: true,
    };
    // Find the document by id and delete it
    const result = await Model.findOneAndUpdate(
      filter,
      { $set: updates },
      {
        new: true, // return the new result instead of the old one
      }
    ).exec();
    // If no results found, return document not found
    if (!result) {
      return res.status(before ? 409 : 404).json({
        success: false,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    } else {
      if (fields[Model.modelName])
        req.auditContext = {
          action: Model.modelName.toLowerCase() + '.delete',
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
        message: 'Successfully Deleted the document by id: ' + req.params.id,
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = remove;
