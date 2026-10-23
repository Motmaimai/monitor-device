const mongoose = require('mongoose');
const Model = mongoose.model('Device');
const { buildDeviceSearch, DeviceSearchError } = require('@/utils/deviceSearch');

// Fields the device inventory table and its Excel export read. Requested with view=summary so the
// list does not ship installed programs, services, USB history… for every row. Detail and edit
// pages re-read the full document through device/read/:id.
const SUMMARY_PROJECTION = {
  removed: 1,
  isOnline: 1,
  lastSeen: 1,
  softwareInfringement: 1,
  isOsChanged: 1,
  isHardwareChanged: 1,
  hasPassword: 1,
  primaryMac: 1,
  info: 1,
  options: 1,
  uuid: 1,
  latestInfo: 1,
  'chassis.type': 1,
  'system.manufacturer': 1,
  'system.model': 1,
  'osInfo.hostname': 1,
  'osInfo.distro': 1,
  'osInfo.release': 1,
  'osInfo.build': 1,
  'osInfo.arch': 1,
  'cpu.brand': 1,
  'cpu.manufacturer': 1,
  'cpu.cores': 1,
  'cpu.physicalCores': 1,
  'mem.total': 1,
  'memLayout.size': 1,
  'memLayout.type': 1,
  'diskLayout.size': 1,
  'diskLayout.type': 1,
  'networkInterfaces.iface': 1,
  'networkInterfaces.ip4': 1,
  'networkInterfaces.mac': 1,
  'networkInterfaces.default': 1,
  'networkInterfaces.internal': 1,
  networkGatewayDefault: 1,
  networkInterfaceDefault: 1,
  created: 1,
  updated: 1,
};

const SORT_FIELDS = {
  created: 'created',
  updated: 'updated',
  lastSeen: 'lastSeen',
  hostname: 'osInfo.hostname',
  username: 'info.username',
  version: 'info.version',
};

const paginatedList = async (req, res) => {
  let search;
  try {
    search = buildDeviceSearch(req.query);
  } catch (error) {
    if (error instanceof DeviceSearchError) {
      return res.status(400).json({ success: false, result: [], message: error.message });
    }
    throw error;
  }

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.max(parseInt(req.query.items, 10) || 10, 1);
  const skip = page * limit - limit;

  const sortField = SORT_FIELDS[req.query.sortBy] || 'created';
  const sortDirection = req.query.sortOrder === 'asc' ? 1 : -1;
  const projection = req.query.view === 'summary' ? SUMMARY_PROJECTION : undefined;

  try {
    const resultsPromise = Model.find(search, projection)
      .where('removed', false)
      .skip(skip)
      .limit(limit)
      .allowDiskUse(true)
      // _id keeps the order stable between pages when the sort field has ties.
      .sort({ [sortField]: sortDirection, _id: sortDirection });

    // Counting the total documents
    const countPromise = Model.countDocuments({ ...search, removed: false });
    const [result, count] = await Promise.all([resultsPromise, countPromise]);
    const pages = Math.ceil(count / limit);

    const pagination = { page, pages, count };
    if (count > 0) {
      return res.status(200).json({
        success: true,
        result,
        pagination,
        message: 'Successfully found all documents',
      });
    } else {
      return res.status(203).json({
        success: true,
        result: [],
        pagination,
        message: 'Collection is Empty',
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      result: [],
      message: error.message,
    });
  }
};

module.exports = paginatedList;
