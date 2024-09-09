const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const softwareCheckSchema = new mongoose.Schema({
  removed: {
    type: Boolean,
    default: false,
  },
  identify: {
    type: String,
    trim: true,
    required: true,
  },
  is_check: {
    type: Boolean,
    trim: true,
    default: true,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});
softwareCheckSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('SoftwareCheck', softwareCheckSchema);
