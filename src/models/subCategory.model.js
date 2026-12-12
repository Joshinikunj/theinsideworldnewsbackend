const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const slugPlugin = require('../plugins/slugPlugin');
const auditPlugin = require('../plugins/auditPlugin');

const subCategorySchema = new Schema(
  {
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    name: localized({ required: true, maxlength: 100 }),
    description: localized({ maxlength: 500 }),
    iconUrl: { type: String, trim: true },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'sub_categories' }
);
subCategorySchema.plugin(slugPlugin, { from: 'name' });
subCategorySchema.plugin(auditPlugin);
module.exports = mongoose.model('SubCategory', subCategorySchema);
