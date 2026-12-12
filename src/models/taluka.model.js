const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const talukaSchema = new Schema(
  {
    district: { type: Schema.Types.ObjectId, ref: 'District', required: true, index: true },
    name: localized({ required: true, maxlength: 100 }),
    code: { type: String, uppercase: true, trim: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'talukas' }
);
talukaSchema.plugin(auditPlugin);
module.exports = mongoose.model('Taluka', talukaSchema);
