const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('Device');
const create = require('./create');
const paginatedList = require('./paginatedList');
const listAll = require('./listAll');
const pingDevice = require('./ping');
const execCmd = require('./execCmd');
const execCmdStream = require('./execCmdStream');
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
const summaryOverview = require('./summaryOverview');
const summaryAlert = require('./summaryAlert');
const summaryTopInstallSoftWare = require('./summaryTopInstallSoftWare');
const summaryTopInstallWindow = require('./summaryTopInstallWindow');
const summaryTopInstallOffice = require('./summaryTopInstallOffice');
const summarySoftwareViolation = require('./summarySoftwareViolation');
const summaryDeviceInfringing = require('./summaryDeviceInfringing');
const officeDevice = require('./officeDevice');
const serviceDevice = require('./serviceDevice');
const windowsDevice = require('./windowsDevice');
const heartbeatDevice = require('./heartbeatDevice');
const licenseDevice = require('./licenseDevice');
const inventoryDevice = require('./inventoryDevice');
const statusDevice = require('./statusDevice');
const hasPassword = require('./hasPassword');

const blockInstall = require('./blockInstall');
const blockSetting = require('./blockSetting');
const blockTaskManager = require('./blockTaskManager');
const blockBluetooth = require('./blockBluetooth');
const blockNetwork = require('./blockNetwork');

const unblockInstall = require('./unblockInstall');
const unblockSetting = require('./unblockSetting');
const unblockTaskManager = require('./unblockTaskManager');
const unblockBluetooth = require('./unblockBluetooth');
const unblockNetwork = require('./unblockNetwork');

const checkDeviceNAC = require('./checkDeviceNAC');

const startRemote = require('./startRemote');
const stopRemote = require('./stopRemote');
const remoteSession = require('./remoteSession');

const softwareViolations = require('./softwareViolations');
const licenseSoftware = require('./licenseSoftware');
const unlicenseSoftware = require('./unlicenseSoftware');

methods.systeminformation = systeminformationDevice;
methods.installedApps = installedAppsDevice;
methods.checkInstalledApps = checkInstalledAppsDevice;
methods.ping = pingDevice;
methods.execCmd = execCmd;
methods.execCmdStart = execCmdStream.start;
methods.execCmdStream = execCmdStream.stream;
methods.execCmdCancel = execCmdStream.cancel;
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
methods.summaryOverview = summaryOverview;
methods.summaryAlert = summaryAlert;
methods.summaryTopInstallSoftWare = summaryTopInstallSoftWare;
methods.summaryTopInstallWindow = summaryTopInstallWindow;
methods.summaryTopInstallOffice = summaryTopInstallOffice;
methods.summarySoftwareViolation = summarySoftwareViolation;
methods.summaryDeviceInfringing = summaryDeviceInfringing;
methods.officeDevice = officeDevice;
methods.serviceDevice = serviceDevice;
methods.windowsDevice = windowsDevice;
methods.heartbeatDevice = heartbeatDevice;
methods.licenseDevice = licenseDevice;
methods.inventoryDevice = inventoryDevice;
methods.statusDevice = statusDevice;
methods.hasPassword = hasPassword;

methods.blockInstall = blockInstall;
methods.blockSetting = blockSetting;
methods.blockTaskManager = blockTaskManager;
methods.blockBluetooth = blockBluetooth;
methods.blockNetwork = blockNetwork;

methods.unblockInstall = unblockInstall;
methods.unblockSetting = unblockSetting;
methods.unblockTaskManager = unblockTaskManager;
methods.unblockBluetooth = unblockBluetooth;
methods.unblockNetwork = unblockNetwork;

methods.checkDeviceNAC = checkDeviceNAC;

methods.stopRemote = stopRemote;
methods.startRemote = startRemote;
methods.remoteCreate = remoteSession.create;
methods.remoteStream = remoteSession.stream;
methods.remoteSignal = remoteSession.signal;
methods.remoteEnd = remoteSession.end;
methods.remoteHostStream = remoteSession.hostStream;
methods.remoteHostSignal = remoteSession.hostSignal;

methods.softwareViolations = softwareViolations;
methods.licenseSoftware = licenseSoftware;
methods.unlicenseSoftware = unlicenseSoftware;

module.exports = methods;
