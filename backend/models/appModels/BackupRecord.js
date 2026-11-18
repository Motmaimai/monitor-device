const mongoose = require('mongoose');
const schema = new mongoose.Schema(
  {
    _id: String,
    kind: { type: String, enum: ['DeviceHistory', 'AuditLog'], required: true },
    status: {
      type: String,
      enum: ['queued', 'archiving', 'verifying', 'purging', 'completed', 'failed', 'interrupted'],
      required: true,
    },
    format: { type: String, default: 'ejsonl-gzip-v1' },
    created: { type: Date, default: Date.now, index: true },
    updated: { type: Date, default: Date.now },
    completedAt: Date,
    cutoff: Date,
    timezone: String,
    scheduledPeriod: String,
    owner: String,
    actor: Object,
    count: { type: Number, default: 0 },
    bytes: Number,
    sha256: String,
    verified: { type: Boolean, default: false },
    purged: { type: Number, default: 0 },
    retained: Number,
    error: String,
    legacyName: String,
    legacySource: String,
    restore: Object,
  },
  { versionKey: false }
);
schema.index({ kind: 1, scheduledPeriod: 1, status: 1 });
schema.index({ created: -1, _id: -1 });
schema.index(
  { legacySource: 1 },
  { unique: true, partialFilterExpression: { legacySource: { $type: 'string' } } }
);
module.exports = mongoose.model('BackupRecord', schema);
