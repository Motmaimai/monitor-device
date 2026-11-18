const { fields, snapshot, changes } = require('../../../utils/auditEvent');
const mongoose = require('mongoose');
const Admin = mongoose.model('Admin');

const remove = async (req, res) => {
  try {
    const before = await Admin.findOne({ _id: req.params.id, removed: false }).lean();
    const filter = { _id: req.params.id, removed: false };
    if (before)
      filter.$and = fields.Admin.map((key) => ({
        [key]: before[key] === undefined ? { $exists: false } : { $eq: before[key] },
      }));
    let updates = {
      removed: true,
    };
    // Find the document by id and delete it
    const result = await Admin.findOneAndUpdate(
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
      req.auditContext = {
        action: 'admin.delete',
        category: 'security',
        resource: { type: 'Admin', id: String(result._id), label: result.username },
        summary: 'Changed administrator account',
        changes: changes(snapshot('Admin', before), snapshot('Admin', result)),
        metadata: { evidence: 'Allowlisted account fields; compare-and-set update' },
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
      error,
    });
  }
};

module.exports = remove;
