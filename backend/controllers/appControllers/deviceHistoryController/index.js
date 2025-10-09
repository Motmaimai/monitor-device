const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('DeviceHistory');
const checkChangeDevice = require('./checkChange');
const checkChangeDetailDevice = require('./checkChangeDetail');

methods.checkChange = checkChangeDevice;
methods.checkChangeDetail = checkChangeDetailDevice;

module.exports = methods;
