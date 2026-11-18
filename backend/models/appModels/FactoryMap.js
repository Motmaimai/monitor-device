const mongoose = require('mongoose');
const { Schema } = mongoose;
const schema = new Schema({
  removed: { type: Boolean, default: false },
  factory: { type: Schema.Types.ObjectId, ref: 'Factory', required: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  floor: { type: String, trim: true, maxlength: 80, default: '' },
  revision: { type: Number, default: 0 },
  background: {
    kind: { type: String, enum: ['reference', 'upload'], required: true },
    dataUrl: { type: String, select: false },
    width: { type: Number, required: true }, height: { type: Number, required: true },
  },
  zones: [{ _id: false, id: String, part: { type: Schema.Types.ObjectId, ref: 'Part' }, name: String,
    x: Number, y: Number, width: Number, height: Number, color: String }],
  placements: [{ _id: false, device: { type: Schema.Types.ObjectId, ref: 'Device' }, zoneId: String, x: Number, y: Number }],
  createdBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
}, { timestamps: { createdAt: 'created', updatedAt: 'updated' } });
schema.index({ factory: 1, removed: 1, name: 1 });
// One physical position per device across every map/floor. Empty maps are not indexed.
schema.index({ 'placements.device': 1 }, { unique: true,
  partialFilterExpression: { 'placements.device': { $exists: true } }, name: 'unique_device_map_location' });
module.exports = mongoose.model('FactoryMap', schema);
