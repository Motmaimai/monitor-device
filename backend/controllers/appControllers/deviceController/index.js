const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('Device');
const create = require('./create');
const paginatedList = require('./paginatedList');
const pingDevice = require('./ping');
const systeminformationDevice = require('./systeminformation');
const installedAppsDevice = require('./installedApps');
const checkInstalledAppsDevice = require('./checkInstalledApps');
const softwareDeviceDevice = require('./softwareDevice');
const updateInfoAgentDevice = require('./updateInfoAgent');
const summaryReportDevice = require('./summaryReport');
const checkOnlineDevice = require('./checkOnline');

methods.systeminformation = systeminformationDevice;
methods.installedApps = installedAppsDevice;
methods.checkInstalledApps = checkInstalledAppsDevice;
methods.ping = pingDevice;
methods.create = create;
methods.list = paginatedList;
methods.softwareDevice = softwareDeviceDevice;
methods.updateInfoAgent = updateInfoAgentDevice;
methods.summaryReport = summaryReportDevice;
methods.checkOnline = checkOnlineDevice;

module.exports = methods;
