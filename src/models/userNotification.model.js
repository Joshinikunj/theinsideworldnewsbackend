const mongoose = require('mongoose');
const { Schema } = mongoose;
const { NOTIFICATION_LINK_TYPE } = require('../const/enums');

// Per-user notification inbox (already resolved to the user's language). Auto-deleted after 90 days.
const userNotificationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    notification: { type: Schema.Types.ObjectId, ref: 'PushNotification', default: null },
    title: { type: String, required: true },
    body: { type: String, required: true },
    imageUrl: { type: String },
    link: {
      type: { type: String, enum: Object.values(NOTIFICATION_LINK_TYPE), default: NOTIFICATION_LINK_TYPE.NONE },
      refId: { type: Schema.Types.ObjectId, default: null },
      url: { type: String },
    },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
  },
  { collection: 'user_notifications', timestamps: { createdAt: true, updatedAt: false } }
);

userNotificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });
userNotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 }); // TTL
module.exports = mongoose.model('UserNotification', userNotificationSchema);
