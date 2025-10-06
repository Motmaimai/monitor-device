const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const deviceSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  info: {
    username: {
      type: String,
      trim: true,
    },
    factory: {
      type: mongoose.Schema.ObjectId,
      ref: 'Factory',
      autopopulate: true,
    },
    part: {
      type: mongoose.Schema.ObjectId,
      ref: 'Part',
      autopopulate: true,
    },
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
  number_check: {
    type: Number,
  },
  createdBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  updated: {
    type: Date,
    default: Date.now,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

deviceSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('Device', deviceSchema);
