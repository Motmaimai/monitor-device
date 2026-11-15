const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const deviceSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  hasPassword: {
    type: Boolean,
    default: false, // Mặc định là không có mật khẩu
  },
  isOsChanged: {
    type: Boolean,
    default: false,
  },
  isHardwareChanged: {
    type: Boolean,
    default: false,
  },
  location: {
    type: String,
    default: 'electron',
  },
  isOnline: {
    type: Boolean,
    default: false,
  },
  lastSeen: {
    type: Date,
    default: Date.now,
  },
  softwareInfringement: {
    type: Boolean,
    default: false, // false no violation : true violation
  },
  primaryMac: {
    type: String,
    index: true,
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
  currentLoad: {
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
  number_check: {
    type: Number,
  },
  options: {
    blockApplication: {
      type: Boolean,
      default: false,
    },
    blockSetting: {
      type: Boolean,
      default: false,
    },
    blockInstall: {
      type: Boolean,
      default: false,
    },
    blockTaskManager: {
      type: Boolean,
      default: false,
    },
    blockNetwork: {
      type: Boolean,
      default: false,
    },
    blockBluetooth: {
      type: Boolean,
      default: false,
    },
  },
  // Phần mềm trong blacklist nhưng đã được duyệt bản quyền RIÊNG cho thiết bị này,
  // nên không còn tính là vi phạm. So khớp với SoftwareCheck theo `identify`.
  licensedSoftware: [
    {
      identify: {
        type: String,
        trim: true,
      },
      appName: {
        type: String,
        trim: true,
      },
      note: {
        type: String,
        trim: true,
      },
      approvedBy: {
        type: String,
        trim: true,
      },
      approvedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
  latestInfo: {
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

deviceSchema.pre('save', function (next) {
  this.updated = new Date();
  if (!this.created) {
    this.created = new Date();
  }
  next();
});

deviceSchema.pre('findOneAndUpdate', function (next) {
  this.set({ updated: new Date() });
  next();
});

deviceSchema.index(
  {
    removed: 1,
    isOnline: 1,
    lastSeen: 1,
  },
  {
    name: 'idx_device_online_lastSeen',
  }
);

// Supports the inventory aggregations' leading $match (removed + optional factory/part).
deviceSchema.index(
  {
    removed: 1,
    'info.factory': 1,
    'info.part': 1,
  },
  {
    name: 'idx_device_removed_factory_part',
  }
);

deviceSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('Device', deviceSchema);
