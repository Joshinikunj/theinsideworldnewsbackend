const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const slugPlugin = require('../plugins/slugPlugin');
const auditPlugin = require('../plugins/auditPlugin');

const tagSchema = new Schema(
  {
    name: localized({ required: true, maxlength: 60 }),
    isActive: { type: Boolean, default: true, index: true },
    usageCount: { type: Number, default: 0, min: 0 },
  },
  { collection: 'tags' }
);
tagSchema.plugin(slugPlugin, { from: 'name' });
tagSchema.plugin(auditPlugin);
module.exports = mongoose.model('Tag', tagSchema);
