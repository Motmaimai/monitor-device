const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const usbWhitelistSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  device: {
    type: mongoose.Schema.ObjectId,
    ref: 'Device',
    required: true,
    // Show real computer info (username / MAC / IPv4 / hostname) in the admin UI instead
    // of a raw id. Scoped select keeps the payload small and avoids pulling the heavy
    // program/service arrays or the factory/part sub-populates.
    autopopulate: { select: 'info.username primaryMac networkInterfaces osInfo.hostname' },
  },
  usbId: {
    type: String,
    trim: true,
    required: true,
  },
  name: {
    type: String,
    trim: true,
    required: true,
  },
  vendorId: {
    type: Number,
    required: true,
  },
  productId: {
    type: Number,
    required: true,
  },
  serialNumber: {
    type: String,
    trim: true,
    required: false,
  },
  manufacturerName: {
    type: String,
    trim: true,
    required: false,
  },
  productName: {
    type: String,
    trim: true,
    required: false,
  },
  deviceVersionMajor: { type: Number },
  deviceVersionMinor: { type: Number },
  deviceVersionSubminor: { type: Number },
  usbVersionMajor: { type: Number },
  usbVersionMinor: { type: Number },
  usbVersionSubminor: { type: Number },
  deviceClass: { type: Number },
  deviceSubclass: { type: Number },
  deviceProtocol: { type: Number },
  bus: { type: String, trim: true },
  address: { type: Number },
  speed: { type: String, trim: true },
  isCheck: {
    type: Boolean,
    default: true,
  },
  // Server-side decision. Orthogonal to `enforcement.state` below: this is what
  // the backend has decided, NOT what the agent has actually applied on Windows.
  status: {
    type: String,
    default: 'approved',
    enum: ['pending', 'approved', 'rejected', 'revoked'],
  },
  // Who asked for this device to be allowed, and how we know (never trust a
  // client-supplied identity blindly; `source` records where it came from).
  requestedBy: { type: String, trim: true },
  requestedBySource: {
    type: String,
    enum: ['windows-user', 'desktop', 'agent', 'unknown'],
    default: 'unknown',
  },
  requestedAt: { type: Date },
  // Admin decision metadata.
  decidedBy: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
  decidedByName: { type: String, trim: true },
  decidedAt: { type: Date },
  decisionReason: { type: String, trim: true },
  // Agent-reported enforcement reality. APPLIED here means the agent actually
  // enforced the current server decision on the machine — it is NEVER set by the
  // server or the desktop, only by the agent's enforcement report.
  enforcement: {
    state: {
      type: String,
      enum: ['DISCOVERED', 'APPLYING', 'APPLIED', 'ENFORCEMENT_FAILED'],
      default: 'DISCOVERED',
    },
    appliedAt: { type: Date },
    lastSyncAt: { type: Date },
    error: { type: String },
  },
  note: {
    type: String,
    required: false,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

usbWhitelistSchema.index({ device: 1, usbId: 1 }, { unique: true });
usbWhitelistSchema.index({ status: 1 });
usbWhitelistSchema.index({ device: 1, status: 1 });

usbWhitelistSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('UsbWhitelist', usbWhitelistSchema);