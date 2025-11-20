const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const toolVersionSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
  },
  version: {
    type: String,
  },
  file: {
    type: String,
  },
  note: {
    type: String,
  },
  windows: {
    type: String,
    default: 'windows10',
    enum: ['windows7', 'windows10'],
  },
  updated: {
    type: Date,
    default: Date.now,
  },
  created: {
    type: Date,
    default: Date.now,
  },
  tran: { type: mongoose.Schema.ObjectId, ref: 'Admin' },
});

toolVersionSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('ToolVersion', toolVersionSchema);
