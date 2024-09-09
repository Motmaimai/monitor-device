const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('ToolVersion');
const lastVersion = require('./lastVersion');

methods.lastVersion = lastVersion;

module.exports = methods;
