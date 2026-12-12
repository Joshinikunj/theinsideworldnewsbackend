const { Schema } = require('mongoose');
const { MEDIA_LIMITS } = require('../const/enums');
const localized = require('./localized');

const MB = 1024 * 1024;

const base = (maxSize, mimeTypes) => ({
  url: { type: String, required: true, trim: true },
  key: { type: String, trim: true }, // storage key (S3 / GCS path) – needed for deletion
  mimeType: {
    type: String,
    required: true,
    enum: { values: mimeTypes, message: 'Unsupported file type: {VALUE}' },
  },
  size: {
    type: Number,
    required: true,
    min: [1, 'File size must be greater than 0'],
    max: [maxSize, `File size must not exceed ${maxSize / MB} MB`],
  }, // bytes
});

const imageSchema = (maxSize = MEDIA_LIMITS.NEWS_IMAGE_MAX_SIZE) =>
  new Schema(
    {
      ...base(maxSize, ['image/jpeg', 'image/png', 'image/webp']),
      width: Number,
      height: Number,
      alt: localized(),
      caption: localized(),
      order: { type: Number, default: 0 },
    },
    { _id: false }
  );

const videoSchema = (maxSize) =>
  new Schema(
    {
      ...base(maxSize, ['video/mp4', 'video/webm', 'video/quicktime']),
      duration: { type: Number, min: 0 }, // seconds
      thumbnailUrl: { type: String, trim: true },
      width: Number,
      height: Number,
    },
    { _id: false }
  );

const pdfSchema = (maxSize = MEDIA_LIMITS.EPAPER_PDF_MAX_SIZE) =>
  new Schema(
    {
      ...base(maxSize, ['application/pdf']),
      pages: { type: Number, min: 1 },
    },
    { _id: false }
  );

module.exports = { imageSchema, videoSchema, pdfSchema };
