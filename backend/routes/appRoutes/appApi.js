const express = require('express');

const { catchErrors } = require('@/handlers/errorHandlers');

const router = express.Router();
router.use('/factory-map', require('./factoryMapApi'));
router.use('/backup', require('./backupApi'));

const { hasPermission } = require('@/middlewares/permission');
const { singleStorageUpload, setFilePathToBody } = require('@/middlewares/uploadMiddleware');

const deviceController = require('@/controllers/appControllers/deviceController');
const deviceHistoryController = require('@/controllers/appControllers/deviceHistoryController');
const softwareCheckController = require('@/controllers/appControllers/softwareCheckController');
const toolVersionController = require('@/controllers/appControllers/toolVersionController');
const factoryController = require('@/controllers/appControllers/factoryController');
const partController = require('@/controllers/appControllers/partController');
const auditLogController = require('@/controllers/appControllers/auditLogController');
const usbWhileListController = require('@/controllers/appControllers/usbWhileListController');

// Preview validates and evaluates a sample without saving a rule or touching agents.
router.route('/software-check/preview').post(hasPermission('read'), catchErrors(softwareCheckController.preview));

// //_________________________________ API for device _____________________
router.route('/device/create').post(hasPermission('create'), catchErrors(deviceController.create));
router.route('/device/read/:id').get(hasPermission('read'), catchErrors(deviceController.read));
router
  .route('/device/update/:id')
  .patch(hasPermission('update'), catchErrors(deviceController.update));
router
  .route('/device/delete/:id')
  .delete(hasPermission('delete'), catchErrors(deviceController.delete));
router
  .route('/device/deleteList')
  .post(hasPermission('delete'), catchErrors(deviceController.deleteList));
router.route('/device/search').get(hasPermission('read'), catchErrors(deviceController.search));
router.route('/device/list').get(hasPermission('read'), catchErrors(deviceController.list));
router.route('/device/filter').get(hasPermission('read'), catchErrors(deviceController.filter));
router.route('/device/listAll').get(hasPermission('read'), catchErrors(deviceController.listAll));
router.route('/device/ping/:id').get(hasPermission('read'), catchErrors(deviceController.ping));
router
  .route('/device/exec-cmd/:id')
  .post(hasPermission('read'), catchErrors(deviceController.execCmd));
// Streaming command lifecycle (privileged: running remote commands is a mutating action).
router
  .route('/device/exec-cmd/:id/start')
  .post(hasPermission('update'), catchErrors(deviceController.execCmdStart));
router
  .route('/device/exec-cmd/:id/stream')
  .get(hasPermission('update'), catchErrors(deviceController.execCmdStream));
router
  .route('/device/exec-cmd/:id/cancel')
  .post(hasPermission('update'), catchErrors(deviceController.execCmdCancel));
router
  .route('/device/systeminformation/:id')
  .get(hasPermission('read'), catchErrors(deviceController.systeminformation));
router
  .route('/device/installed-apps/:id')
  .get(hasPermission('read'), catchErrors(deviceController.installedApps));
router
  .route('/device/check-installed-apps/:id')
  .get(hasPermission('read'), catchErrors(deviceController.checkInstalledApps));
router
  .route('/device/software-device')
  .get(hasPermission('read'), catchErrors(deviceController.softwareDevice));
router
  .route('/device/summary-report')
  .get(hasPermission('read'), catchErrors(deviceController.summaryReport));
router
  .route('/device/check-online/:id')
  .get(hasPermission('read'), catchErrors(deviceController.checkOnline));
router
  .route('/device/summary-count')
  .get(hasPermission('read'), catchErrors(deviceController.summaryCount));
router
  .route('/device/summary-count')
  .get(hasPermission('read'), catchErrors(deviceController.summaryCount));
router
  .route('/device/summary-overview')
  .get(hasPermission('read'), catchErrors(deviceController.summaryOverview));
router
  .route('/device/summary-status')
  .get(hasPermission('read'), catchErrors(deviceController.summaryStatus));
router
  .route('/device/summary-alert')
  .get(hasPermission('read'), catchErrors(deviceController.summaryAlert));
router
  .route('/device/summary-top-install-softWare')
  .get(hasPermission('read'), catchErrors(deviceController.summaryTopInstallSoftWare));
router
  .route('/device/summary-top-install-window')
  .get(hasPermission('read'), catchErrors(deviceController.summaryTopInstallWindow));
router
  .route('/device/summary-top-install-office')
  .get(hasPermission('read'), catchErrors(deviceController.summaryTopInstallOffice));
router
  .route('/device/summary-software-violation')
  .get(hasPermission('read'), catchErrors(deviceController.summarySoftwareViolation));
router
  .route('/device/summary-device-infringing')
  .get(hasPermission('read'), catchErrors(deviceController.summaryDeviceInfringing));
router
  .route('/device/office-device')
  .get(hasPermission('read'), catchErrors(deviceController.officeDevice));
router
  .route('/device/service-device')
  .get(hasPermission('read'), catchErrors(deviceController.serviceDevice));
router
  .route('/device/windows-device')
  .get(hasPermission('read'), catchErrors(deviceController.windowsDevice));
router
  .route('/device/block-install/:id')
  .post(hasPermission('create'), catchErrors(deviceController.blockInstall));
router
  .route('/device/block-setting/:id')
  .post(hasPermission('create'), catchErrors(deviceController.blockSetting));
router
  .route('/device/block-task-manager/:id')
  .post(hasPermission('create'), catchErrors(deviceController.blockTaskManager));
router
  .route('/device/block-bluetooth/:id')
  .post(hasPermission('create'), catchErrors(deviceController.blockBluetooth));
router
  .route('/device/block-network/:id')
  .post(hasPermission('create'), catchErrors(deviceController.blockNetwork));

router
  .route('/device/unblock-install/:id')
  .post(hasPermission('create'), catchErrors(deviceController.unblockInstall));
router
  .route('/device/unblock-setting/:id')
  .post(hasPermission('create'), catchErrors(deviceController.unblockSetting));
router
  .route('/device/unblock-task-manager/:id')
  .post(hasPermission('create'), catchErrors(deviceController.unblockTaskManager));
router
  .route('/device/unblock-bluetooth/:id')
  .post(hasPermission('create'), catchErrors(deviceController.unblockBluetooth));
router
  .route('/device/unblock-network/:id')
  .post(hasPermission('create'), catchErrors(deviceController.unblockNetwork));

router
  .route('/device/stop-remote/:id')
  .post(hasPermission('create'), catchErrors(deviceController.stopRemote));
router
  .route('/device/start-remote/:id')
  .post(hasPermission('create'), catchErrors(deviceController.startRemote));
// Remote desktop signaling (WebRTC). Privileged: controlling a device is a mutating action.
router
  .route('/device/remote/:id/create')
  .post(hasPermission('update'), catchErrors(deviceController.remoteCreate));
router
  .route('/device/remote/:id/stream')
  .get(hasPermission('update'), catchErrors(deviceController.remoteStream));
router
  .route('/device/remote/:id/signal')
  .post(hasPermission('update'), catchErrors(deviceController.remoteSignal));
router
  .route('/device/remote/:id/end')
  .post(hasPermission('update'), catchErrors(deviceController.remoteEnd));
router
  .route('/device/software-violations/:deviceId')
  .get(hasPermission('read'), catchErrors(deviceController.softwareViolations));
router
  .route('/device/license-software/:deviceId')
  .post(hasPermission('update'), catchErrors(deviceController.licenseSoftware));
router
  .route('/device/unlicense-software/:deviceId')
  .post(hasPermission('update'), catchErrors(deviceController.unlicenseSoftware));
// //_________________________________ API for device history _____________________
router
  .route('/device-history/create')
  .post(hasPermission('create'), catchErrors(deviceHistoryController.create));
router
  .route('/device-history/read/:id')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.read));
router
  .route('/device-history/update/:id')
  .patch(hasPermission('update'), catchErrors(deviceHistoryController.update));
router
  .route('/device-history/delete/:id')
  .delete(hasPermission('delete'), catchErrors(deviceHistoryController.delete));
router
  .route('/device-history/search')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.search));
router
  .route('/device-history/list')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.list));
router
  .route('/device-history/filter')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.filter));
router
  .route('/device-history/listAll')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.listAll));
router
  .route('/device-history/check-change/:deviceId')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.checkChange));
router
  .route('/device-history/check-change-detail/:deviceId')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.checkChangeDetail));
router
  .route('/device-history/scan-change')
  .get(hasPermission('read'), catchErrors(deviceHistoryController.scanChange));
// //_________________________________ API for software check _____________________
router
  .route('/software-check/create')
  .post(hasPermission('create'), catchErrors(softwareCheckController.create));
router
  .route('/software-check/read/:id')
  .get(hasPermission('read'), catchErrors(softwareCheckController.read));
router
  .route('/software-check/update/:id')
  .patch(hasPermission('update'), catchErrors(softwareCheckController.update));
router
  .route('/software-check/delete/:id')
  .delete(hasPermission('delete'), catchErrors(softwareCheckController.delete));
router
  .route('/software-check/search')
  .get(hasPermission('read'), catchErrors(softwareCheckController.search));
router
  .route('/software-check/list')
  .get(hasPermission('read'), catchErrors(softwareCheckController.list));
router
  .route('/software-check/filter')
  .get(hasPermission('read'), catchErrors(softwareCheckController.filter));
router
  .route('/software-check/listAll')
  .get(hasPermission('read'), catchErrors(softwareCheckController.listAll));
// //_________________________________ API for tool version _____________________
router
  .route('/tool-version/create')
  .post(
    hasPermission(),
    singleStorageUpload({ entity: 'tool-version', fieldName: 'file' }),
    setFilePathToBody('file'),
    catchErrors(toolVersionController.create)
  );
router
  .route('/tool-version/read/:id')
  .get(hasPermission('read'), catchErrors(toolVersionController.read));
router
  .route('/tool-version/update/:id')
  .patch(
    hasPermission(),
    singleStorageUpload({ entity: 'tool-version', fieldName: 'file' }),
    setFilePathToBody('file'),
    catchErrors(toolVersionController.update)
  );
router
  .route('/tool-version/delete/:id')
  .delete(hasPermission('delete'), catchErrors(toolVersionController.delete));
router
  .route('/tool-version/search')
  .get(hasPermission('read'), catchErrors(toolVersionController.search));
router
  .route('/tool-version/list')
  .get(hasPermission('read'), catchErrors(toolVersionController.list));
router
  .route('/tool-version/filter')
  .get(hasPermission('read'), catchErrors(toolVersionController.filter));
router
  .route('/tool-version/listAll')
  .get(hasPermission('read'), catchErrors(toolVersionController.listAll));
// //_________________________________ API for factory _____________________
router
  .route('/factory/create')
  .post(hasPermission('create'), catchErrors(factoryController.create));
router.route('/factory/read/:id').get(hasPermission('read'), catchErrors(factoryController.read));
router
  .route('/factory/update/:id')
  .patch(hasPermission('update'), catchErrors(factoryController.update));
router
  .route('/factory/delete/:id')
  .delete(hasPermission('delete'), catchErrors(factoryController.delete));
router.route('/factory/search').get(hasPermission('read'), catchErrors(factoryController.search));
router.route('/factory/list').get(hasPermission('read'), catchErrors(factoryController.list));
router.route('/factory/filter').get(hasPermission('read'), catchErrors(factoryController.filter));
router.route('/factory/listAll').get(hasPermission('read'), catchErrors(factoryController.listAll));
// //_________________________________ API for part _____________________
router.route('/part/create').post(hasPermission('create'), catchErrors(partController.create));
router.route('/part/read/:id').get(hasPermission('read'), catchErrors(partController.read));
router.route('/part/update/:id').patch(hasPermission('update'), catchErrors(partController.update));
router
  .route('/part/delete/:id')
  .delete(hasPermission('delete'), catchErrors(partController.delete));
router.route('/part/search').get(hasPermission('read'), catchErrors(partController.search));
router.route('/part/list').get(hasPermission('read'), catchErrors(partController.list));
router.route('/part/filter').get(hasPermission('read'), catchErrors(partController.filter));
router.route('/part/listAll').get(hasPermission('read'), catchErrors(partController.listAll));
// //_________________________________ API for audit log _____________________
router.route('/audit-log/list').get(hasPermission('read'), auditLogController.guard, catchErrors(auditLogController.list));
router.get('/audit-log/health', hasPermission('read'), auditLogController.guard, catchErrors(auditLogController.health));
router.get('/audit-log/read/:id', hasPermission('read'), auditLogController.guard, catchErrors(auditLogController.read));
router.post('/audit-log/export', hasPermission('download'), auditLogController.guard, catchErrors(auditLogController.exportCsv));
// //_________________________________ API for usb while list _____________________
router.route('/usb-while-list/create').post(hasPermission('create'), catchErrors(usbWhileListController.create));
router.route('/usb-while-list/read/:id').get(hasPermission('read'), catchErrors(usbWhileListController.read));
router.route('/usb-while-list/update/:id').patch(hasPermission('update'), catchErrors(usbWhileListController.update));
router
  .route('/usb-while-list/delete/:id')
  .delete(hasPermission('delete'), catchErrors(usbWhileListController.delete));
router.route('/usb-while-list/search').get(hasPermission('read'), catchErrors(usbWhileListController.search));
router.route('/usb-while-list/list').get(hasPermission('read'), catchErrors(usbWhileListController.list));
router.route('/usb-while-list/filter').get(hasPermission('read'), catchErrors(usbWhileListController.filter));
router.route('/usb-while-list/listAll').get(hasPermission('read'), catchErrors(usbWhileListController.listAll));
// USB Control admin decisions (approve/reject/revoke are race-safe status transitions + audit).
router.route('/usb-while-list/overview').get(hasPermission('read'), catchErrors(usbWhileListController.overview));
router.route('/usb-while-list/approve/:id').post(hasPermission('update'), catchErrors(usbWhileListController.approve));
router.route('/usb-while-list/reject/:id').post(hasPermission('update'), catchErrors(usbWhileListController.reject));
router.route('/usb-while-list/revoke/:id').post(hasPermission('update'), catchErrors(usbWhileListController.revoke));

module.exports = router;
