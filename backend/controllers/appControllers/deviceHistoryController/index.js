const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('DeviceHistory');
const checkChangeDevice = require('./checkChange');
const checkChangeDetailDevice = require('./checkChangeDetail');
const scanChange = require('./scanChange');

methods.checkChange = checkChangeDevice;
methods.checkChangeDetail = checkChangeDetailDevice;
methods.scanChange = scanChange;

module.exports = methods;
