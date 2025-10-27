const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('Device');
const create = require('./create');
const paginatedList = require('./paginatedList');
const pingDevice = require('./ping');
const systeminformationDevice = require('./systeminformation');
const installedAppsDevice = require('./installedApps');
const checkInstalledAppsDevice = require('./checkInstalledApps');

methods.systeminformation = systeminformationDevice;
methods.installedApps = installedAppsDevice;
methods.checkInstalledApps = checkInstalledAppsDevice;
methods.ping = pingDevice;
methods.create = create;
methods.list = paginatedList;

module.exports = methods;
