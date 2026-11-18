const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const auditLogSchema = new mongoose.Schema({
  schemaVersion: Number,
  eventId: { type: String, immutable: true },
  requestId: { type: String, index: true },
  source: String,
  category: String,
  action: String,
  resource: Object,
  outcome: String,
  severity: String,
  summary: String,
  changes: [Object],
  metadata: Object,
  removed: {
    type: Boolean,
    default: false,
  },
  timestamp: {
    type: Date,
  },
  user: {
    type: Object,
  },
  request: {
    type: Object,
  },
  response: {
    type: Object,
  },
  created: {
    type: Date,
    default: Date.now,
  },
});

auditLogSchema.index({ timestamp: -1, _id: -1 });
auditLogSchema.index({ schemaVersion: 1, outcome: 1, timestamp: -1 });
auditLogSchema.index({ 'user.id': 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });
auditLogSchema.index({ eventId: 1 }, { unique: true, partialFilterExpression: { eventId: { $type: 'string' } } });

auditLogSchema.pre('save', function (next) {
  this.created = new Date();
  next();
});

auditLogSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('AuditLog', auditLogSchema);
