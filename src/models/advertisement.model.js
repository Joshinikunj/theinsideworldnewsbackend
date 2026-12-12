const mongoose = require('mongoose');
const { Schema } = mongoose;
const { AD_TYPE, AD_PLACEMENT, AD_STATUS, PLATFORM, MEDIA_LIMITS } = require('../const/enums');
const localized = require('../utils/localized');
const { imageSchema, videoSchema } = require('../utils/mediaSchemas');
const auditPlugin = require('../plugins/auditPlugin');

const advertisementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 }, // internal name
    advertiser: {
      name: { type: String, required: true, trim: true },
      email: { type: String, trim: true, lowercase: true },
      mobile: { type: String, trim: true },
    },
    type: { type: String, enum: Object.values(AD_TYPE), required: true },
    placements: {
      type: [{ type: String, enum: Object.values(AD_PLACEMENT) }],
      validate: { validator: (a) => a.length > 0, message: 'At least one placement is required' },
    },

    // Creative
    image: { type: imageSchema(MEDIA_LIMITS.AD_IMAGE_MAX_SIZE), default: undefined },
    video: { type: videoSchema(MEDIA_LIMITS.NEWS_VIDEO_MAX_SIZE), default: undefined },
    headline: localized({ maxlength: 150 }),
    ctaText: localized({ maxlength: 40 }),
    redirectUrl: { type: String, trim: true },

    // Schedule
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: Object.values(AD_STATUS), default: AD_STATUS.DRAFT },
    priority: { type: Number, default: 0 }, // higher shows first

    // Targeting (empty array = everyone)
    targeting: {
      languages: [{ type: String, lowercase: true }],
      platforms: [{ type: String, enum: Object.values(PLATFORM) }],
      countries: [{ type: Schema.Types.ObjectId, ref: 'Country' }],
      states: [{ type: Schema.Types.ObjectId, ref: 'State' }],
      districts: [{ type: Schema.Types.ObjectId, ref: 'District' }],
      categories: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
    },
    hideForPremium: { type: Boolean, default: true }, // premium users get an ad-free experience

    // Delivery caps & tracking
    limits: { maxImpressions: { type: Number, default: null }, maxClicks: { type: Number, default: null } },
    stats: {
      impressions: { type: Number, default: 0, min: 0 },
      clicks: { type: Number, default: 0, min: 0 },
    },
  },
  { collection: 'advertisements' }
);

advertisementSchema.pre('validate', function () {
  if (this.endDate <= this.startDate) throw new Error('endDate must be after startDate');
  if (this.type === AD_TYPE.VIDEO && !this.video) throw new Error('video is required for VIDEO ads');
  if (this.type !== AD_TYPE.VIDEO && !this.image) throw new Error('image is required for this ad type');
});

advertisementSchema.index({ status: 1, startDate: 1, endDate: 1, priority: -1 });
advertisementSchema.index({ placements: 1, status: 1 });

// Active ads for a placement right now
advertisementSchema.statics.findActive = function (placement) {
  const now = new Date();
  return this.find({
    status: AD_STATUS.ACTIVE,
    placements: placement,
    startDate: { $lte: now },
    endDate: { $gte: now },
  }).sort({ priority: -1 });
};

advertisementSchema.plugin(auditPlugin);
module.exports = mongoose.model('Advertisement', advertisementSchema);
