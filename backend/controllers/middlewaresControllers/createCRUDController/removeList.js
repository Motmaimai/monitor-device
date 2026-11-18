const removeList = async (Model, req, res) => {
  try {
    const { ids } = req.body;

    // 1. Kiểm tra đầu vào
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or empty list of IDs provided',
      });
    }

    // 2. Thực hiện cập nhật hàng loạt
    const result = await Model.updateMany(
      { _id: { $in: ids }, removed: false },
      { $set: { removed: true } }
    ).exec();

    // 3. Phản hồi kết quả
    if (result.matchedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'No documents found to delete',
      });
    }

    req.auditContext = {
      action: Model.modelName.toLowerCase() + '.bulk-delete',
      resource: { type: Model.modelName },
      summary: 'Removed records in bulk',
      metadata: {
        requestedIds: ids.slice(0, 30),
        requestedCount: ids.length,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
        evidence: 'Counts only; target ID sample may be truncated',
      },
    };
    return res.status(200).json({
      success: true,
      message: `Successfully removed ${result.modifiedCount} documents`,
      result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      error: error,
    });
  }
};

module.exports = removeList;
