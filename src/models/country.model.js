const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const countrySchema = new Schema(
  {
    name: localized({ required: true, maxlength: 100 }),
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // IN
    dialCode: { type: String, trim: true }, // +91
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'countries' }
);
countrySchema.plugin(auditPlugin);
module.exports = mongoose.model('Country', countrySchema);
