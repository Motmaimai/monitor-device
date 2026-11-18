const mongoose = require('mongoose');
const { normalizeUrl, compareVersions } = require('../../utils/softwareMatcher');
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
  // OR within one field, AND across configured fields. Legacy rules remain valid.
  publishers: [{ tag: { type: String, trim: true, maxlength: 256 } }],
  identifiers: [{ tag: { type: String, trim: true, maxlength: 512 } }],
  productUrls: [{ tag: { type: String, trim: true, maxlength: 2048,
    validate: { validator: (v) => !v || Boolean(normalizeUrl(v)), message: 'Invalid HTTP(S) product URL' } } }],
  versionMin: { type: String, trim: true, default: '', validate: {
    validator: (v) => !v || compareVersions(v, v) === 0,
    message: 'Invalid numeric version',
  } },
  versionMax: { type: String, trim: true, default: '', validate: {
    validator: (v) => !v || compareVersions(v, v) === 0,
    message: 'Invalid numeric version',
  } },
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
