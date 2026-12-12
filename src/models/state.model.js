const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const stateSchema = new Schema(
  {
    country: { type: Schema.Types.ObjectId, ref: 'Country', required: true, index: true },
    name: localized({ required: true, maxlength: 100 }),
    code: { type: String, uppercase: true, trim: true }, // MH
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'states' }
);
stateSchema.index({ country: 1, code: 1 }, { unique: true, sparse: true });
stateSchema.plugin(auditPlugin);
module.exports = mongoose.model('State', stateSchema);
