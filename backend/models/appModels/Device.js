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
  // Cached explanatory results; the shared evaluator remains authoritative.
  infringingSoftware: { type: [mongoose.Schema.Types.Mixed], default: [] },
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
  // Trustworthiness of the canonical identity used at registration (see deviceIdentity.js).
  // AMBIGUOUS = no reliable hardware/OS uuid; such records are flagged for review, not merged.
  identityConfidence: {
    type: String,
    enum: ['VERIFIED', 'AMBIGUOUS'],
    default: 'VERIFIED',
  },
  needsIdentityReview: {
    type: Boolean,
    default: false,
  },
  // Set by the duplicate-cleanup migration when a redundant record is soft-merged into a canonical
  // one (reversible: clear this + removed to undo). Never written during normal registration.
  mergedInto: {
    type: mongoose.Schema.ObjectId,
    ref: 'Device',
    default: null,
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
      softwareCheckId: { type: mongoose.Schema.ObjectId, ref: 'SoftwareCheck' },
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

// Canonical-identity lookups used by registration dedup and the duplicate audit. Non-unique on
// purpose: existing production data may already contain duplicates; a unique index would fail to
// build until after cleanup (see docs/device-duplicate-audit.md). These speed up the lookup and
// make the audit groupings index-backed instead of a collection scan.
deviceSchema.index({ 'uuid.hardware': 1 }, { name: 'idx_device_uuid_hardware' });
deviceSchema.index({ 'uuid.os': 1 }, { name: 'idx_device_uuid_os' });
deviceSchema.index({ primaryMac: 1 }, { name: 'idx_device_primary_mac' });

const softwareMailFields = ['program', 'licensedSoftware', 'infringingSoftware', 'softwareInfringement', 'removed'];
deviceSchema.pre('save', function (next) {
  this.$locals.softwareMailChanged = this.isNew || softwareMailFields.some(field => this.isModified(field));
  next();
});
deviceSchema.post('save', function (document) {
  if (document.$locals.softwareMailChanged) require('../../services/softwareAlertEmail').enqueue(document._id);
});
for (const operation of ['findOneAndUpdate', 'updateOne']) {
  deviceSchema.post(operation, function (result) {
    if (!result || result.matchedCount === 0) return;
    const update = this.getUpdate() || {};
    const fields = [...Object.keys(update), ...Object.keys(update.$set || {}), ...Object.keys(update.$unset || {})];
    if (fields.some(field => softwareMailFields.some(name => field === name || field.startsWith(name + '.')))) {
      const id = this.getFilter()._id || result?._id;
      if (id && (typeof id !== 'object' || typeof id.toHexString === 'function')) require('../../services/softwareAlertEmail').enqueue(id);
    }
  });
}
deviceSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('Device', deviceSchema);
