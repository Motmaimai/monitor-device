const { loadSoftwareChecks, normalizeAppName, matchSoftware } = require('@/utils/softwareHelper');
const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const SoftwareCheck = mongoose.model('SoftwareCheck'); // Thêm model SoftwareCheck

const inventoryDevice = async (req, res) => {
  try {
    // 1. Tìm document theo ID
    const device = await Model.findOne({ _id: req.params.id, removed: false });

    if (!device) {
      return res.status(200).json({
        success: false,
        message: 'No document found by this id: ' + req.params.id,
      });
    } 

    // 2. Cập nhật inventory mới từ client lên DB
    const updatedDevice = await Model.findOneAndUpdate(
      { _id: req.params.id },
      {
        $set: {
          ...req.body,
        },
      },
      {
        new: true,
      }
    ).exec();

    // 3. Tiến hành chạy logic check phần mềm vi phạm ngay tại server
    const softwareChecks = await loadSoftwareChecks();
    const programs = updatedDevice.program || [];
    
    let isViolated = false;
    const violatedList = [];

    for (const prog of programs) {
      const rawName = prog.DisplayName || prog.appName || '';
      const canonicalName = normalizeAppName(rawName);
      if (!canonicalName) continue;

      const matched = matchSoftware(canonicalName, softwareChecks);
      if (matched) {
        isViolated = true;
        violatedList.push({
          appName: rawName,
          identify: matched.identify,
          levelViolation: matched.levelViolation,
        });
      }
    }

    // 4. CẬP NHẬT TRẠNG THÁI VI PHẠM VÀO DATABASE
    // Dù isViolated là true hay false, ta đều cập nhật để đồng bộ trạng thái
    await Model.updateOne(
      { _id: req.params.id },
      { $set: { softwareInfringement: isViolated } }
    );

    // 5. Trả về kết quả cho client kèm theo trạng thái vi phạm
    return res.status(200).json({
      success: true,
      result: updatedDevice,
      isViolated: isViolated,         // Cờ báo hiệu cho client có khóa mạng hay không
      violatedList: violatedList,     // Danh sách chi tiết các phần mềm vi phạm (nếu cần log)
      message: 'Device inventory updated and checked successfully',
    });

  } catch (error) {
    // Server Error
    return res.status(500).json({
      success: false,
      result: null,
      message: error.message,
      error: error,
    });
  }
};

module.exports = inventoryDevice;