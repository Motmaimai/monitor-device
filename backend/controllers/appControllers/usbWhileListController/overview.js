const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');

/** Dashboard counters for the admin USB Control overview. All live from the DB. */
const overview = async (req, res) => {
  try {
    const byStatusAgg = await UsbWhitelist.aggregate([
      { $match: { removed: false } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byStatus = { pending: 0, approved: 0, rejected: 0, revoked: 0 };
    for (const row of byStatusAgg) if (row._id in byStatus) byStatus[row._id] = row.count;

    const [enforcementFailed, approvedNotApplied] = await Promise.all([
      UsbWhitelist.countDocuments({ removed: false, 'enforcement.state': 'ENFORCEMENT_FAILED' }),
      // Approved by the server but the agent has not confirmed it applied the policy.
      UsbWhitelist.countDocuments({
        removed: false,
        status: 'approved',
        'enforcement.state': { $ne: 'APPLIED' },
      }),
    ]);

    return res.status(200).json({
      success: true,
      result: {
        pending: byStatus.pending,
        approved: byStatus.approved,
        rejected: byStatus.rejected,
        revoked: byStatus.revoked,
        enforcementFailed,
        approvedNotApplied,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message, error });
  }
};

module.exports = overview;
