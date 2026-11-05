const mongoose = require('mongoose');
const UsbWhitelist = mongoose.model('UsbWhitelist');

// Scoped computer fields shown in the admin UI (keeps the payload small — no heavy
// program/service arrays, no factory/part sub-populate).
const DEVICE_FIELDS = 'info.username primaryMac networkInterfaces osInfo.hostname';
const SKIP_PARAMS = new Set(['page', 'items', 'sortBy', 'sortOrder']);

/**
 * Admin USB list. Replaces the generic paginatedList (which calls `.populate()` with no
 * arguments — a no-op) so the device ref is actually populated with real computer info.
 */
const list = async (req, res) => {
  try {
    const params = req.query || {};
    const and = [{ removed: false }];
    for (const key of Object.keys(params)) {
      if (SKIP_PARAMS.has(key)) continue;
      const value = params[key];
      if (value === undefined || value === null || value === '') continue;
      // status is an exact match; other fields are a case-insensitive contains.
      if (key === 'status') and.push({ status: String(value) });
      else and.push({ [key]: { $regex: new RegExp(String(value), 'i') } });
    }
    const query = { $and: and };

    const page = parseInt(params.page, 10) || 1;
    const limit = parseInt(params.items, 10) || 10;
    const skip = (page - 1) * limit;

    const [result, count] = await Promise.all([
      UsbWhitelist.find(query)
        .skip(skip)
        .limit(limit)
        .sort({ created: -1 })
        .populate('device', DEVICE_FIELDS)
        .lean(),
      UsbWhitelist.countDocuments(query),
    ]);

    const pages = Math.ceil(count / limit) || 0;
    return res.status(count > 0 ? 200 : 203).json({
      success: true,
      result,
      pagination: { page, pages, count },
      message: count > 0 ? 'Successfully found all documents' : 'Collection is Empty',
    });
  } catch (error) {
    return res.status(500).json({ success: false, result: [], message: error.message, error });
  }
};

module.exports = list;
module.exports.DEVICE_FIELDS = DEVICE_FIELDS;
