const express = require('express');

const { catchErrors } = require('@/handlers/errorHandlers');

const router = express.Router();

const deviceController = require('@/controllers/appControllers/deviceController');
const deviceHistoryController = require('@/controllers/appControllers/deviceHistoryController');
const toolVersionController = require('@/controllers/appControllers/toolVersionController');

// //_________________________________ API for device history _____________________
router.route('/device-history/create').post(catchErrors(deviceHistoryController.create));
// //_________________________________ API for device _____________________
router.route('/device/create').post(catchErrors(deviceController.create));
// //_________________________________ API for tool version _____________________
router.route('/tool-version/last-version').get(catchErrors(toolVersionController.lastVersion));

module.exports = router;
