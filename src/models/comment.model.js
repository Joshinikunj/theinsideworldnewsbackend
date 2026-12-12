const mongoose = require('mongoose');
const { Schema } = mongoose;
const { TARGET_MODEL, COMMENT_STATUS } = require('../const/enums');
const auditPlugin = require('../plugins/auditPlugin');

// Comments on News or Reel (supports one-level replies via `parent`)
const commentSchema = new Schema(
  {
    targetModel: { type: String, enum: [TARGET_MODEL.NEWS, TARGET_MODEL.REEL], required: true },
    target: { type: Schema.Types.ObjectId, required: true, refPath: 'targetModel' },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    parent: { type: Schema.Types.ObjectId, ref: 'Comment', default: null },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    status: { type: String, enum: Object.values(COMMENT_STATUS), default: COMMENT_STATUS.ACTIVE },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    reportCount: { type: Number, default: 0, min: 0 },
    stats: {
      likes: { type: Number, default: 0, min: 0 },
      replies: { type: Number, default: 0, min: 0 },
    },
  },
  { collection: 'comments' }
);

commentSchema.index({ targetModel: 1, target: 1, parent: 1, status: 1, createdAt: -1 });
commentSchema.index({ parent: 1, createdAt: 1 });
commentSchema.plugin(auditPlugin);
module.exports = mongoose.model('Comment', commentSchema);
