const mongoose = require('mongoose');
const { Schema } = mongoose;
const { STATIC_PAGE_TYPE } = require('../const/enums');
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

// About Us / Privacy Policy / Terms & Conditions (one document per type)
const staticPageSchema = new Schema(
  {
    type: {
      type: String,
      enum: Object.values(STATIC_PAGE_TYPE),
      required: true,
      unique: true,
    },
    title: localized({ required: true, maxlength: 200 }),
    content: localized({ required: true }), // HTML / markdown
    version: { type: String, default: '1.0' },
    isActive: { type: Boolean, default: true },
    publishedAt: { type: Date, default: Date.now },
  },
  { collection: 'static_pages' }
);

staticPageSchema.plugin(auditPlugin);
module.exports = mongoose.model('StaticPage', staticPageSchema);
