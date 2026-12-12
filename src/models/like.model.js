const mongoose = require('mongoose');
const { Schema } = mongoose;
const { TARGET_MODEL } = require('../const/enums');

// One document per (user, target). Target can be News, Reel or Comment.
const likeSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    targetModel: { type: String, enum: Object.values(TARGET_MODEL), required: true },
    target: { type: Schema.Types.ObjectId, required: true, refPath: 'targetModel' },
  },
  { collection: 'likes', timestamps: { createdAt: true, updatedAt: false } }
);

likeSchema.index({ user: 1, targetModel: 1, target: 1 }, { unique: true }); // prevents double-like
likeSchema.index({ targetModel: 1, target: 1 });
module.exports = mongoose.model('Like', likeSchema);
