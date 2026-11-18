const { fields, snapshot, changes } = require('../../../utils/auditEvent');
const mongoose = require('mongoose');
const Admin = mongoose.model('Admin');

const update = async (req, res) => {
  try {
    const before = await Admin.findOne({ _id: req.params.id, removed: false }).lean();
    const filter = { _id: req.params.id, removed: false };
    if (before)
      filter.$and = fields.Admin.map((key) => ({
        [key]: before[key] === undefined ? { $exists: false } : { $eq: before[key] },
      }));
    let updates = {
      role: req.body.role,
      username: req.body.username,
      email: req.body.email,
      name: req.body.name,
      surname: req.body.surname,
      photo: req.body.photo,
      access: req.body.access,
      option: req.body.option,
    };

    // Find document by id and updates with the required fields
    const result = await Admin.findOneAndUpdate(
      filter,
      { $set: updates },
      {
        new: true, // return the new result instead of the old one
      }
    ).exec();

    if (!result) {
      return res.status(before ? 409 : 404).json({
        success: false,
        result: null,
        message: 'No document found by this id: ' + req.params.id,
      });
    }
    req.auditContext = {
      action: 'admin.update',
      category: 'security',
      resource: { type: 'Admin', id: String(result._id), label: result.username },
      summary: 'Changed administrator account',
      changes: changes(snapshot('Admin', before), snapshot('Admin', result)),
      metadata: { evidence: 'Allowlisted account fields; compare-and-set update' },
    };
    return res.status(200).json({
      success: true,
      result: {
        _id: result._id,
        enabled: result.enabled,
        username: result.username,
        email: result.email,
        name: result.name,
        surname: result.surname,
        photo: result.photo,
        role: result.role,
      },
      message: 'we update this document by this id: ' + req.params.id,
    });
  } catch (error) {
    // Server Error
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error,
    });
  }
};

module.exports = update;
