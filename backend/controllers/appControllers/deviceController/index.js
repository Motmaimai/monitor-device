const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('Device');
const create = require('./create');
const paginatedList = require('./paginatedList');
const pingDevice = require('./ping');
const systeminformationDevice = require('./systeminformation');
const installedAppsDevice = require('./installedApps');

methods.systeminformation = systeminformationDevice;
methods.installedApps = installedAppsDevice;
methods.ping = pingDevice;
methods.create = create;
methods.list = paginatedList;

module.exports = methods;
