const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const deviceHistorySchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  device: { type: mongoose.Schema.ObjectId, ref: 'Device', required: true },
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
    server: {
      type: String,
      trim: true,
    },
    version: {
      type: String,
      trim: true,
    },
  },
  windowsKey: {
    type: Object,
  },
  office: [
    {
      productName: {
        type: String,
        trim: true,
      },
      last5Key: {
        type: String,
        trim: true,
      },
    },
  ],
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
  fsSize: {
    type: Object,
  },
  networkInterfaces: {
    type: Object,
  },
  networkStats: {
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
  time: {
    type: Object,
  },
  program: {
    type: Object,
  },
  services: {
    type: Object,
  },
  updated: {
    type: Date,
    default: Date.now,
  },
  created: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

deviceHistorySchema.pre('save', function (next) {
  this.updated = new Date();
  this.created = new Date();
  next();
});

deviceHistorySchema.pre('findOneAndUpdate', function (next) {
  this.set({ updated: new Date() });
  next();
});

deviceHistorySchema.index(
  {
    device: 1,
    created: -1,
  },
  {
    name: 'idx_device_created',
  }
);

deviceHistorySchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('DeviceHistory', deviceHistorySchema);
