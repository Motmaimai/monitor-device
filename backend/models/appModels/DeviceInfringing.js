const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const deviceInfringingSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  device: { type: mongoose.Schema.ObjectId, ref: 'Device', required: true },
  infringingSoftware: {
    type: String,
    trim: true,
  },
  note: {
    type: String,
    trim: true,
  },
  confirm: {
    type: Boolean,
    default: false,
  },
  created: {
    type: Date,
    default: Date.now,
  },
  updated: {
    type: Date,
    default: Date.now,
  },
});

deviceInfringingSchema.pre('save', function (next) {
  this.updated = new Date();
  this.created = new Date();
  next();
});

deviceInfringingSchema.pre('findOneAndUpdate', function (next) {
  this.set({ updated: new Date() });
  next();
});

deviceInfringingSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('DeviceInfringing', deviceInfringingSchema);
