const mongoose = require('mongoose');
const { Schema } = mongoose;
const { NOTIFICATION_AUDIENCE, NOTIFICATION_STATUS, NOTIFICATION_LINK_TYPE, PLATFORM } = require('../const/enums');
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

// Admin-created push campaign (sent via FCM). Title/body are localized so each
// user receives the message in their preferredLanguage.
const pushNotificationSchema = new Schema(
  {
    title: localized({ required: true, maxlength: 100 }),
    body: localized({ required: true, maxlength: 300 }),
    imageUrl: { type: String, trim: true },

    link: {
      type: { type: String, enum: Object.values(NOTIFICATION_LINK_TYPE), default: NOTIFICATION_LINK_TYPE.NONE },
      refId: { type: Schema.Types.ObjectId, default: null }, // News / Reel / EPaper / Category id
      url: { type: String, trim: true },
    },

    audience: {
      type: { type: String, enum: Object.values(NOTIFICATION_AUDIENCE), default: NOTIFICATION_AUDIENCE.ALL },
      users: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      platforms: [{ type: String, enum: Object.values(PLATFORM) }],
      languages: [{ type: String, lowercase: true }],
      categories: [{ type: Schema.Types.ObjectId, ref: 'Category' }],
      states: [{ type: Schema.Types.ObjectId, ref: 'State' }],
      districts: [{ type: Schema.Types.ObjectId, ref: 'District' }],
    },

    status: { type: String, enum: Object.values(NOTIFICATION_STATUS), default: NOTIFICATION_STATUS.DRAFT, index: true },
    scheduledAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    saveToInbox: { type: Boolean, default: true }, // also create UserNotification rows

    stats: {
      targeted: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      opened: { type: Number, default: 0 },
    },
    failureReason: { type: String },
  },
  { collection: 'push_notifications' }
);

pushNotificationSchema.pre('validate', function () {
  if (this.status === NOTIFICATION_STATUS.SCHEDULED && !this.scheduledAt)
    throw new Error('scheduledAt is required for scheduled notifications');
  const t = this.link && this.link.type;
  if (t === NOTIFICATION_LINK_TYPE.URL && !this.link.url) throw new Error('link.url is required for URL links');
  if (['NEWS', 'REEL', 'EPAPER', 'CATEGORY'].includes(t) && !this.link.refId)
    throw new Error('link.refId is required for this link type');
});

pushNotificationSchema.index({ status: 1, scheduledAt: 1 });
pushNotificationSchema.plugin(auditPlugin);
module.exports = mongoose.model('PushNotification', pushNotificationSchema);
