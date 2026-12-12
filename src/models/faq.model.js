const mongoose = require('mongoose');
const { Schema } = mongoose;
const { FAQ_CATEGORY } = require('../const/enums');
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const faqSchema = new Schema(
  {
    question: localized({ required: true, maxlength: 500 }),
    answer: localized({ required: true }),
    category: { type: String, enum: Object.values(FAQ_CATEGORY), default: FAQ_CATEGORY.GENERAL, index: true },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'faqs' }
);

faqSchema.index({ isActive: 1, category: 1, order: 1 });
faqSchema.plugin(auditPlugin);
module.exports = mongoose.model('Faq', faqSchema);
