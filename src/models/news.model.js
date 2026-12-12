const mongoose = require('mongoose');
const { Schema } = mongoose;
const { CONTENT_STATUS, MEDIA_LIMITS } = require('../const/enums');
const localized = require('../utils/localized');
const { flattenLocalized } = require('../utils/localized');
const { imageSchema, videoSchema } = require('../utils/mediaSchemas');
const { locationSchema } = require('../utils/locationRefs');
const slugPlugin = require('../plugins/slugPlugin');
const auditPlugin = require('../plugins/auditPlugin');

const newsSchema = new Schema(
  {
    // ---- Content (multi-language) ----
    title: localized({ required: true, maxlength: 300 }),
    summary: localized({ maxlength: 600 }),
    content: localized({ required: true }), // HTML / rich text

    // ---- Media: up to 5 images (2MB each) + 1 video (10MB) ----
    images: {
      type: [imageSchema(MEDIA_LIMITS.NEWS_IMAGE_MAX_SIZE)],
      default: [],
      validate: {
        validator: (a) => a.length <= MEDIA_LIMITS.NEWS_IMAGE_MAX_COUNT,
        message: `A news item can have at most ${MEDIA_LIMITS.NEWS_IMAGE_MAX_COUNT} images`,
      },
    },
    video: { type: videoSchema(MEDIA_LIMITS.NEWS_VIDEO_MAX_SIZE), default: undefined },

    // ---- Classification ----
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    subCategory: { type: Schema.Types.ObjectId, ref: 'SubCategory', default: null },
    tags: [{ type: Schema.Types.ObjectId, ref: 'Tag' }],
    author: { type: Schema.Types.ObjectId, ref: 'Author', required: true, index: true },
    location: { type: locationSchema, default: () => ({}) },

    // ---- Publishing workflow: Draft / Scheduled / Published ----
    status: { type: String, enum: Object.values(CONTENT_STATUS), default: CONTENT_STATUS.DRAFT },
    scheduledAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },

    // ---- Sponsored ----
    isSponsored: { type: Boolean, default: false },
    sponsor: {
      name: { type: String, trim: true },
      logoUrl: { type: String, trim: true },
      linkUrl: { type: String, trim: true },
      label: localized({ maxlength: 60 }), // e.g. "Sponsored" / "प्रायोजित"
    },

    // ---- Flags ----
    isPremium: { type: Boolean, default: false }, // premium-only article
    isFeatured: { type: Boolean, default: false },
    isBreaking: { type: Boolean, default: false },
    allowComments: { type: Boolean, default: true },

    // ---- Denormalized counters (update with $inc) ----
    stats: {
      views: { type: Number, default: 0, min: 0 },
      likes: { type: Number, default: 0, min: 0 },
      comments: { type: Number, default: 0, min: 0 },
      bookmarks: { type: Number, default: 0, min: 0 },
      shares: { type: Number, default: 0, min: 0 },
    },

    // ---- SEO / search helpers ----
    seo: { metaTitle: localized({ maxlength: 70 }), metaDescription: localized({ maxlength: 170 }) },
    availableLanguages: { type: [String], default: [], index: true }, // auto-filled from title keys
    searchText: { type: String, select: false },
  },
  { collection: 'news' }
);

newsSchema.plugin(slugPlugin, { from: 'title', suffix: true });

newsSchema.pre('validate', function () {
  if (this.status === CONTENT_STATUS.SCHEDULED) {
    if (!this.scheduledAt) throw new Error('scheduledAt is required for scheduled news');
    if (this.isModified('scheduledAt') && this.scheduledAt <= new Date())
      throw new Error('scheduledAt must be in the future');
  }
  if (this.status === CONTENT_STATUS.PUBLISHED && !this.publishedAt) this.publishedAt = new Date();
  if (this.isSponsored && !(this.sponsor && this.sponsor.name))
    throw new Error('sponsor.name is required for sponsored news');
});

newsSchema.pre('save', function () {
  this.availableLanguages = this.title ? [...this.title.keys()] : [];
  this.searchText = [flattenLocalized(this.title), flattenLocalized(this.summary), flattenLocalized(this.content)]
    .join(' ')
    .replace(/<[^>]*>/g, ' ')
    .slice(0, 20000);
});

// Run from a cron job (e.g. every minute) to publish due scheduled news
newsSchema.statics.publishDue = function () {
  const now = new Date();
  return this.updateMany(
    { status: CONTENT_STATUS.SCHEDULED, scheduledAt: { $lte: now } },
    { $set: { status: CONTENT_STATUS.PUBLISHED, publishedAt: now } }
  );
};

newsSchema.index({ status: 1, publishedAt: -1 });
newsSchema.index({ status: 1, scheduledAt: 1 });
newsSchema.index({ category: 1, status: 1, publishedAt: -1 });
newsSchema.index({ subCategory: 1, status: 1, publishedAt: -1 });
newsSchema.index({ tags: 1 });
newsSchema.index({ 'location.state': 1, 'location.district': 1, status: 1, publishedAt: -1 });
newsSchema.index({ isSponsored: 1, status: 1 });
newsSchema.index({ isFeatured: 1, isBreaking: 1, status: 1 });
newsSchema.index({ searchText: 'text' });

newsSchema.plugin(auditPlugin);
module.exports = mongoose.model('News', newsSchema);
