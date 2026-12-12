const mongoose = require('mongoose');
const { Schema } = mongoose;
const { PAYMENT_STATUS, PAYMENT_GATEWAY } = require('../const/enums');
const auditPlugin = require('../plugins/auditPlugin');

const paymentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    plan: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true },
    subscription: { type: Schema.Types.ObjectId, ref: 'UserSubscription', default: null },
    gateway: { type: String, enum: Object.values(PAYMENT_GATEWAY), required: true },
    gatewayOrderId: { type: String, trim: true, index: true },
    gatewayPaymentId: { type: String, trim: true },
    gatewaySignature: { type: String, select: false },
    receipt: { type: String, trim: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR', uppercase: true },
    status: { type: String, enum: Object.values(PAYMENT_STATUS), default: PAYMENT_STATUS.CREATED, index: true },
    paidAt: { type: Date, default: null },
    failureReason: { type: String },
    rawResponse: { type: Schema.Types.Mixed, select: false }, // gateway webhook payload
  },
  { collection: 'payments' }
);

paymentSchema.index({ gateway: 1, gatewayPaymentId: 1 }, { unique: true, sparse: true });
paymentSchema.plugin(auditPlugin);
module.exports = mongoose.model('Payment', paymentSchema);
