const express = require('express');

const { catchErrors } = require('@/handlers/errorHandlers');

const router = express.Router();

const deviceController = require('@/controllers/appControllers/deviceController');
const deviceHistoryController = require('@/controllers/appControllers/deviceHistoryController');
const toolVersionController = require('@/controllers/appControllers/toolVersionController');
const factoryController = require('@/controllers/appControllers/factoryController');
const partController = require('@/controllers/appControllers/partController');

// //_________________________________ API for device history _____________________
router.route('/device-history/create').post(catchErrors(deviceHistoryController.create));
// //_________________________________ API for device _____________________
router.route('/device/create').post(catchErrors(deviceController.create));
// //_________________________________ API for tool version _____________________
router.route('/tool-version/last-version').get(catchErrors(toolVersionController.lastVersion));
// //_________________________________ API for factory _____________________
router.route('/factory/listAll').get(catchErrors(factoryController.listAll));
// //_________________________________ API for part _____________________
router.route('/part/listAll').get(catchErrors(partController.listAll));

module.exports = router;
