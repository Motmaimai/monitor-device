const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    _id: String,
    revision: { type: Number, default: 0 },
    activeKeys: [String],
    outbox: [Object],
    lastDeviceUpdated: Date,
  },
  { timestamps: true }
);
module.exports = mongoose.model('SoftwareMailState', schema);
