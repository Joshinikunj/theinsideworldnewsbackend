const mongoose = require('mongoose');
const { Schema } = mongoose;
const { SUBSCRIPTION_STATUS } = require('../const/enums');
const auditPlugin = require('../plugins/auditPlugin');

const userSubscriptionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true },
    payment: { type: Schema.Types.ObjectId, ref: 'Payment', default: null },
    status: { type: String, enum: Object.values(SUBSCRIPTION_STATUS), default: SUBSCRIPTION_STATUS.PENDING },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    autoRenew: { type: Boolean, default: false },
    cancelledAt: { type: Date, default: null },
    // snapshot at purchase time (plan price may change later)
    priceSnapshot: { amount: Number, currency: String, durationDays: Number },
  },
  { collection: 'user_subscriptions' }
);

userSubscriptionSchema.index({ user: 1, status: 1, endAt: -1 });
userSubscriptionSchema.index({ status: 1, endAt: 1 }); // expiry cron

userSubscriptionSchema.virtual('isActive').get(function () {
  return this.status === SUBSCRIPTION_STATUS.ACTIVE && this.endAt && this.endAt > new Date();
});

userSubscriptionSchema.statics.findActiveFor = function (userId) {
  return this.findOne({ user: userId, status: SUBSCRIPTION_STATUS.ACTIVE, endAt: { $gt: new Date() } }).sort({ endAt: -1 });
};

userSubscriptionSchema.plugin(auditPlugin);
module.exports = mongoose.model('UserSubscription', userSubscriptionSchema);
