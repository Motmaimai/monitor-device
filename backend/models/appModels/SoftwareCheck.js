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
  isCheck: {
    type: Boolean,
    trim: true,
    default: true,
  },
  levelViolation: {
    type: String,
    default: 'none',
    enum: ['none', 'low_rick', 'medium_rick', 'high_rick', 'critical', 'undefined_rick'],
  },
  note: {
    type: String,
    required: false,
  },
  keywords: [
    {
      tag: {
        type: String,
        required: false,
      },
    },
  ],
  excludes: [
    {
      tag: {
        type: String,
        required: false,
      },
    },
  ],
  created: {
    type: Date,
    default: Date.now,
  },
});
softwareCheckSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('SoftwareCheck', softwareCheckSchema);
