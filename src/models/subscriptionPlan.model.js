const mongoose = require('mongoose');
const { Schema } = mongoose;
const localized = require('../utils/localized');
const auditPlugin = require('../plugins/auditPlugin');

const subscriptionPlanSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // MONTHLY, YEARLY
    name: localized({ required: true, maxlength: 100 }),
    description: localized({ maxlength: 500 }),
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0, default: null },
    currency: { type: String, default: 'INR', uppercase: true },
    durationDays: { type: Number, required: true, min: 1 },
    trialDays: { type: Number, default: 0, min: 0 },
    features: {
      adFree: { type: Boolean, default: true },
      premiumContent: { type: Boolean, default: true },
      ePaperAccess: { type: Boolean, default: true },
    },
    // In-app purchase product ids
    productIds: { googlePlay: String, appStore: String },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { collection: 'subscription_plans' }
);
subscriptionPlanSchema.plugin(auditPlugin);
module.exports = mongoose.model('SubscriptionPlan', subscriptionPlanSchema);
