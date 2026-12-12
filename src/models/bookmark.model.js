const mongoose = require('mongoose');
const { Schema } = mongoose;
const { TARGET_MODEL } = require('../const/enums');

const bookmarkSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetModel: { type: String, enum: [TARGET_MODEL.NEWS, TARGET_MODEL.REEL], required: true },
    target: { type: Schema.Types.ObjectId, required: true, refPath: 'targetModel' },
  },
  { collection: 'bookmarks', timestamps: { createdAt: true, updatedAt: false } }
);

bookmarkSchema.index({ user: 1, targetModel: 1, target: 1 }, { unique: true });
bookmarkSchema.index({ user: 1, createdAt: -1 });
module.exports = mongoose.model('Bookmark', bookmarkSchema);
