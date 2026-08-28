const createCRUDController = require('@/controllers/middlewaresControllers/createCRUDController');
const methods = createCRUDController('UsbWhitelist');

const usbCheck = require('./usbCheck');
methods.usbCheck = usbCheck;

module.exports = methods;
