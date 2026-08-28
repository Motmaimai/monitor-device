const express = require('express');

const { catchErrors } = require('@/handlers/errorHandlers');

const router = express.Router();

const deviceController = require('@/controllers/appControllers/deviceController');
const deviceHistoryController = require('@/controllers/appControllers/deviceHistoryController');
const toolVersionController = require('@/controllers/appControllers/toolVersionController');
const factoryController = require('@/controllers/appControllers/factoryController');
const partController = require('@/controllers/appControllers/partController');
const settingController = require('@/controllers/coreControllers/settingController');
const usbWhileListController = require('@/controllers/appControllers/usbWhileListController');
// //_________________________________ API for device history _____________________
router.route('/device-history/create').post(catchErrors(deviceHistoryController.create));
// //_________________________________ API for device _____________________
router.route('/device/create').post(catchErrors(deviceController.create));
router.route('/device/read/:id').get(catchErrors(deviceController.read));
router.route('/device/update-info-agent/:mac').get(catchErrors(deviceController.updateInfoAgent));
router.route('/device/heartbeat/:id').post(catchErrors(deviceController.heartbeatDevice));
router.route('/device/license/:id').post(catchErrors(deviceController.licenseDevice));
router.route('/device/inventory/:id').post(catchErrors(deviceController.inventoryDevice));
router.route('/device/status/:id').post(catchErrors(deviceController.statusDevice));
router.route('/device/has-password/:id').post(catchErrors(deviceController.hasPassword));

router.route('/device/check-device-nac/:ip').get(catchErrors(deviceController.checkDeviceNAC));
// //_________________________________ API for tool version _____________________
router.route('/tool-version/last-version').get(catchErrors(toolVersionController.lastVersion));
// //_________________________________ API for factory _____________________
router.route('/factory/listAll').get(catchErrors(factoryController.listAll));
// //_________________________________ API for part _____________________
router.route('/part/listAll').get(catchErrors(partController.listAll));
// //_________________________________ API for usb while list _____________________
router.route('/part/listAll').get(catchErrors(partController.listAll));
// //_________________________________ API for setting _____________________
router
  .route('/usb-while-list/usb-check/:device')
  .post(catchErrors(usbWhileListController.usbCheck));

router.route('/device/software-device').get(catchErrors(deviceController.softwareDevice));
router.route('/device-history/scanChange').get(catchErrors(deviceHistoryController.scanChange));

module.exports = router;
