const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('Device');
const create = require('./create');
const paginatedList = require('./paginatedList');
const listAll = require('./listAll');
const pingDevice = require('./ping');
const systeminformationDevice = require('./systeminformation');
const installedAppsDevice = require('./installedApps');
const checkInstalledAppsDevice = require('./checkInstalledApps');
const softwareDeviceDevice = require('./softwareDevice');
const updateInfoAgentDevice = require('./updateInfoAgent');
const summaryReportDevice = require('./summaryReport');
const checkOnlineDevice = require('./checkOnline');
const checkInstalledSoftware = require('./checkInstalledSoftware');
const summaryCount = require('./summaryCount');
const summaryStatus = require('./summaryStatus');
const summaryAlert = require('./summaryAlert');
const summaryTopInstallSoftWare = require('./summaryTopInstallSoftWare');
const officeDevice = require('./officeDevice');
const windowsDevice = require('./windowsDevice');
const statusDevice = require('./statusDevice');

const blockInstall = require('./blockInstall');
const blockSetting = require('./blockSetting');
const blockTaskManager = require('./blockTaskManager');
const blockUSB = require('./blockUSB');

const unblockInstall = require('./unblockInstall');
const unblockSetting = require('./unblockSetting');
const unblockTaskManager = require('./unblockTaskManager');
const unblockUSB = require('./unblockUSB');

methods.systeminformation = systeminformationDevice;
methods.installedApps = installedAppsDevice;
methods.checkInstalledApps = checkInstalledAppsDevice;
methods.ping = pingDevice;
methods.create = create;
methods.list = paginatedList;
methods.listAll = listAll;
methods.softwareDevice = softwareDeviceDevice;
methods.updateInfoAgent = updateInfoAgentDevice;
methods.summaryReport = summaryReportDevice;
methods.checkOnline = checkOnlineDevice;
methods.checkInstalledSoftware = checkInstalledSoftware;
methods.summaryCount = summaryCount;
methods.summaryStatus = summaryStatus;
methods.summaryAlert = summaryAlert;
methods.summaryTopInstallSoftWare = summaryTopInstallSoftWare;
methods.officeDevice = officeDevice;
methods.windowsDevice = windowsDevice;
methods.statusDevice = statusDevice;

methods.blockInstall = blockInstall;
methods.blockSetting = blockSetting;
methods.blockTaskManager = blockTaskManager;
methods.blockUSB = blockUSB;

methods.unblockInstall = unblockInstall;
methods.unblockSetting = unblockSetting;
methods.unblockTaskManager = unblockTaskManager;
methods.unblockUSB = unblockUSB;

module.exports = methods;
