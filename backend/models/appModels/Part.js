const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const partSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  factory: {
    type: mongoose.Schema.ObjectId,
    ref: 'Factory',
    required: true,
    autopopulate: true,
  },
  name: {
    type: String,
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

partSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('Part', partSchema);
