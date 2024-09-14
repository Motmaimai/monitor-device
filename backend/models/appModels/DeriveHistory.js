const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const deviceHistorySchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  device: { type: mongoose.Schema.ObjectId, ref: 'Device', required: true },
  info: {
    type: Object,
  },
  cpu: {
    type: Object,
  },
  cpuCache: {
    type: Object,
  },
  mem: {
    type: Object,
  },
  memLayout: {
    type: Object,
  },
  graphics: {
    type: Object,
  },
  battery: {
    type: Object,
  },
  osInfo: {
    type: Object,
  },
  uuid: {
    type: Object,
  },
  versions: {
    type: Object,
  },
  diskLayout: {
    type: Object,
  },
  networkInterfaces: {
    type: Object,
  },
  networkGatewayDefault: {
    type: Object,
  },
  networkInterfaceDefault: {
    type: Object,
  },
  wifiNetworks: {
    type: Object,
  },
  system: {
    type: Object,
  },
  bios: {
    type: Object,
  },
  baseboard: {
    type: Object,
  },
  chassis: {
    type: Object,
  },
  audio: {
    type: Object,
  },
  bluetoothDevices: {
    type: Object,
  },
  printer: {
    type: Object,
  },
  usb: {
    type: Object,
  },
  program: {
    type: Object,
  },
  updated: {
    type: Date,
    default: Date.now,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

deviceHistorySchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('DeviceHistory', deviceHistorySchema);
