const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const villageSchema = new Schema(
  {
    taluka: { type: Schema.Types.ObjectId, ref: 'Taluka', required: true, index: true },
    name: localized({ required: true, maxlength: 100 }),
    code: { type: String, trim: true },
    pincode: { type: String, trim: true, match: [/^\d{4,10}$/, 'Invalid pincode'] },
    geo: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number] }, // [lng, lat]
    },
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'villages' }
);
villageSchema.index({ geo: '2dsphere' }, { sparse: true });
villageSchema.plugin(auditPlugin);
module.exports = mongoose.model('Village', villageSchema);
