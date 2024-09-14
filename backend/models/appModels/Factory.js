const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const factorySchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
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

factorySchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('Factory', factorySchema);
