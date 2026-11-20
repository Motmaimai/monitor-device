const express = require('express');

const { catchErrors } = require('@/handlers/errorHandlers');

const router = express.Router();

const deviceController = require('@/controllers/appControllers/deviceController');
const deviceHistoryController = require('@/controllers/appControllers/deviceHistoryController');
const toolVersionController = require('@/controllers/appControllers/toolVersionController');
const factoryController = require('@/controllers/appControllers/factoryController');
const partController = require('@/controllers/appControllers/partController');
const usbWhileListController = require('@/controllers/appControllers/usbWhileListController');
const agentSecurityController = require('@/controllers/coreControllers/agentSecurityController');

router.post('/agent-security/verify', catchErrors(agentSecurityController.verify));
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
// Remote desktop HOST side (device desktop app). Authenticated by sessionId + one-time nonce,
// not an admin token — see remoteSession.js / docs/remote-desktop-design.md.
router.route('/device/remote/host/stream').get(catchErrors(deviceController.remoteHostStream));
router.route('/device/remote/host/signal').post(catchErrors(deviceController.remoteHostSignal));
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
// User (desktop → agent) asks for a device to be approved; annotates only, never grants.
router
  .route('/usb-while-list/request/:device')
  .post(catchErrors(usbWhileListController.requestAccess));
// Agent pulls the enforcement set for its machine (default-deny anything not allowed here).
router
  .route('/usb-while-list/policies/:device')
  .get(catchErrors(usbWhileListController.policies));
// Agent reports whether it actually applied the policy (APPLYING/APPLIED/ENFORCEMENT_FAILED).
router
  .route('/usb-while-list/enforcement/:device')
  .post(catchErrors(usbWhileListController.reportEnforcement));

router.route('/device/software-device').get(catchErrors(deviceController.softwareDevice));
router.route('/device-history/scanChange').get(catchErrors(deviceHistoryController.scanChange));

module.exports = router;
