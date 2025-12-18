const mongoose = require('mongoose');
mongoose.Promise = global.Promise;

const auditLogSchema = new mongoose.Schema({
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

auditLogSchema.pre('save', function (next) {
  this.created = new Date();
  next();
});

auditLogSchema.plugin(require('mongoose-autopopulate'));
module.exports = mongoose.model('AuditLog', auditLogSchema);
