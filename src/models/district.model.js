const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const districtSchema = new Schema(
  {
    state: { type: Schema.Types.ObjectId, ref: 'State', required: true, index: true },
    name: localized({ required: true, maxlength: 100 }),
    code: { type: String, uppercase: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'districts' }
);
districtSchema.plugin(auditPlugin);
module.exports = mongoose.model('District', districtSchema);
