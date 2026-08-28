const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const usbWhitelistSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  device: { type: mongoose.Schema.ObjectId, ref: 'Device', required: true },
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
  status: {
    type: String,
    default: 'approved', 
    enum: ['pending', 'approved', 'rejected'],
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

usbWhitelistSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('UsbWhitelist', usbWhitelistSchema);