const mongoose = require('mongoose');
const { Schema } = mongoose;
const { PLATFORM } = require('../const/enums');
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const appVersionSchema = new Schema(
  {
    platform: {
      type: String,
      enum: [PLATFORM.ANDROID, PLATFORM.IOS], // device type
      required: true,
    },
    versionNumber: {
      type: String,
      required: true,
      trim: true,
      match: [/^\d+\.\d+\.\d+$/, 'versionNumber must look like 1.0.0'],
    },
    buildNumber: { type: Number, default: null },
    link: { type: String, required: true, trim: true }, // Play Store / App Store URL
    isRequired: { type: Boolean, default: false }, // true = force update
    releaseNotes: localized(),
    releasedAt: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
  },
  { collection: 'app_versions' }
);

appVersionSchema.index({ platform: 1, versionNumber: 1 }, { unique: true });

appVersionSchema.statics.getLatest = function (platform) {
  return this.findOne({ platform, isActive: true }).sort({ buildNumber: -1, releasedAt: -1 });
};

appVersionSchema.plugin(auditPlugin);
module.exports = mongoose.model('AppVersion', appVersionSchema);
