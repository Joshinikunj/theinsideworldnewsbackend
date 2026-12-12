const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const slugPlugin = require('../plugins/slugPlugin');
const auditPlugin = require('../plugins/auditPlugin');

const categorySchema = new Schema(
  {
    name: localized({ required: true, maxlength: 100 }),
    description: localized({ maxlength: 500 }),
    iconUrl: { type: String, trim: true },
    imageUrl: { type: String, trim: true },
    color: { type: String, trim: true, match: [/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Invalid hex color'] },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
    showInMenu: { type: Boolean, default: true },
  },
  { collection: 'categories' }
);
categorySchema.plugin(slugPlugin, { from: 'name' });
categorySchema.plugin(auditPlugin);
module.exports = mongoose.model('Category', categorySchema);
