const mongoose = require('mongoose');
const auditPlugin = require('../plugins/auditPlugin');
const { Schema } = mongoose;

const languageSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, lowercase: true, trim: true }, // en, hi, mr
    name: { type: String, required: true, trim: true }, // Hindi
    nativeName: { type: String, required: true, trim: true }, // हिन्दी
    direction: { type: String, enum: ['ltr', 'rtl'], default: 'ltr' },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
    order: { type: Number, default: 0 },
  },
  { collection: 'languages' }
);

// Only one default language at a time
languageSchema.pre('save', async function () {
  if (this.isDefault && this.isModified('isDefault')) {
    await this.constructor.updateMany({ _id: { $ne: this._id }, isDefault: true }, { isDefault: false });
  }
});

languageSchema.plugin(auditPlugin);
module.exports = mongoose.model('Language', languageSchema);
