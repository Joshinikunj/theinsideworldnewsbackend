const mongoose = require('mongoose');
const { Schema } = mongoose;
const { CONTENT_STATUS, MEDIA_LIMITS } = require('../const/enums');
const localized = require('../utils/localized');
const { videoSchema } = require('../utils/mediaSchemas');
const { locationSchema } = require('../utils/locationRefs');
const auditPlugin = require('../plugins/auditPlugin');

const reelSchema = new Schema(
  {
    caption: localized({ required: true, maxlength: 500 }),
    video: { type: videoSchema(MEDIA_LIMITS.REEL_VIDEO_MAX_SIZE), required: true }, // 1 video, max 10MB
    category: { type: Schema.Types.ObjectId, ref: 'Category', default: null },
    tags: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
    author: { type: Schema.Types.ObjectId, ref: 'Author', required: true, index: true },
    location: { type: locationSchema, default: () => ({}) },

    status: { type: String, enum: Object.values(CONTENT_STATUS), default: CONTENT_STATUS.DRAFT },
    scheduledAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    allowComments: { type: Boolean, default: true },
    isPremium: { type: Boolean, default: false },

    stats: {
      views: { type: Number, default: 0, min: 0 },
      likes: { type: Number, default: 0, min: 0 },
      comments: { type: Number, default: 0, min: 0 },
      bookmarks: { type: Number, default: 0, min: 0 },
      shares: { type: Number, default: 0, min: 0 },
    },
  },
  { collection: 'reels' }
);

reelSchema.pre('validate', function () {
  if (this.status === CONTENT_STATUS.SCHEDULED) {
    if (!this.scheduledAt) throw new Error('scheduledAt is required for scheduled reels');
    if (this.isModified('scheduledAt') && this.scheduledAt <= new Date())
      throw new Error('scheduledAt must be in the future');
  }
  if (this.status === CONTENT_STATUS.PUBLISHED && !this.publishedAt) this.publishedAt = new Date();
});

reelSchema.statics.publishDue = function () {
  const now = new Date();
  return this.updateMany(
    { status: CONTENT_STATUS.SCHEDULED, scheduledAt: { $lte: now } },
    { $set: { status: CONTENT_STATUS.PUBLISHED, publishedAt: now } }
  );
};

reelSchema.index({ status: 1, publishedAt: -1 });
reelSchema.index({ status: 1, scheduledAt: 1 });
reelSchema.index({ category: 1, status: 1, publishedAt: -1 });
reelSchema.index({ tags: 1 });
reelSchema.index({ 'location.state': 1, status: 1, publishedAt: -1 });

reelSchema.plugin(auditPlugin);
module.exports = mongoose.model('Reel', reelSchema);
