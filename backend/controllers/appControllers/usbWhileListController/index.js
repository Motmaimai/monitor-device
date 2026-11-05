const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('UsbWhitelist');

// Admin list/read override the generic CRUD ones to populate device with computer info.
methods.list = require('./list');
methods.read = require('./read');

// Agent-facing (public API, scoped to the agent's own device)
methods.usbCheck = require('./usbCheck');
methods.requestAccess = require('./requestAccess');
methods.policies = require('./policies');
methods.reportEnforcement = require('./reportEnforcement');

// Admin-facing (behind isValidAdminToken + hasPermission)
methods.approve = require('./approve');
methods.reject = require('./reject');
methods.revoke = require('./revoke');
methods.overview = require('./overview');

module.exports = methods;
