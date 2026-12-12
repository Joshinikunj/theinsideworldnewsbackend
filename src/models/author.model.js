const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const slugPlugin = require('../plugins/slugPlugin');
const auditPlugin = require('../plugins/auditPlugin');

const authorSchema = new Schema(
  {
    name: localized({ required: true, maxlength: 120 }),
    bio: localized({ maxlength: 1000 }),
    designation: localized({ maxlength: 100 }), // Reporter, Editor...
    avatarUrl: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    mobile: { type: String, trim: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null }, // optional login account
    social: {
      twitter: String,
      facebook: String,
      instagram: String,
      youtube: String,
      website: String,
    },
    isActive: { type: Boolean, default: true, index: true },
    stats: {
      news: { type: Number, default: 0 },
      reels: { type: Number, default: 0 },
    },
  },
  { collection: 'authors' }
);
authorSchema.plugin(slugPlugin, { from: 'name' });
authorSchema.plugin(auditPlugin);
module.exports = mongoose.model('Author', authorSchema);
