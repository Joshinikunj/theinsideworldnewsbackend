const mongoose = require('mongoose');
const { Schema } = mongoose;
const { CONTENT_STATUS, MEDIA_LIMITS } = require('../const/enums');
const localized = require('../utils/localized');
const { pdfSchema, imageSchema } = require('../utils/mediaSchemas');
const auditPlugin = require('../plugins/auditPlugin');

const ePaperSchema = new Schema(
  {
    title: localized({ required: true, maxlength: 200 }),
    language: { type: String, required: true, lowercase: true, index: true }, // edition language (Language.code)
    edition: { type: String, trim: true }, // e.g. "Mumbai", "Pune City"
    publishDate: { type: Date, required: true },
    pdf: { type: pdfSchema(MEDIA_LIMITS.EPAPER_PDF_MAX_SIZE), required: true }, // PDF max 5MB
    coverImage: { type: imageSchema(MEDIA_LIMITS.NEWS_IMAGE_MAX_SIZE), default: undefined },
    state: { type: Schema.Types.ObjectId, ref: 'State', default: null },
    district: { type: Schema.Types.ObjectId, ref: 'District', default: null },
    status: { type: String, enum: Object.values(CONTENT_STATUS), default: CONTENT_STATUS.DRAFT },
    isPremium: { type: Boolean, default: false },
    stats: {
      views: { type: Number, default: 0, min: 0 },
      downloads: { type: Number, default: 0, min: 0 },
    },
  },
  { collection: 'epapers' }
);

ePaperSchema.index({ status: 1, publishDate: -1 });
ePaperSchema.index({ language: 1, edition: 1, publishDate: -1 });
ePaperSchema.plugin(auditPlugin);
module.exports = mongoose.model('EPaper', ePaperSchema);
