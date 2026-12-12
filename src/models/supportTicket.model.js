const mongoose = require('mongoose');
const { Schema } = mongoose;
const { TICKET_STATUS, TICKET_PRIORITY, TICKET_CATEGORY, MEDIA_LIMITS } = require('../const/enums');
const { imageSchema } = require('../utils/mediaSchemas');
const auditPlugin = require('../plugins/auditPlugin');

const replySchema = new Schema(
  {
    by: { type: String, enum: ['USER', 'ADMIN'], required: true },
    admin: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const supportTicketSchema = new Schema(
  {
    ticketNo: { type: String, unique: true, index: true }, // auto: TKT-XXXXXXXX
    user: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true }, // null = guest
    name: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true },
    mobile: { type: String, trim: true },
    category: { type: String, enum: Object.values(TICKET_CATEGORY), default: TICKET_CATEGORY.GENERAL },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    attachments: {
      type: [imageSchema(MEDIA_LIMITS.TICKET_IMAGE_MAX_SIZE)],
      validate: {
        validator: (a) => a.length <= MEDIA_LIMITS.TICKET_IMAGE_MAX_COUNT,
        message: `Maximum ${MEDIA_LIMITS.TICKET_IMAGE_MAX_COUNT} attachments allowed`,
      },
    },
    status: { type: String, enum: Object.values(TICKET_STATUS), default: TICKET_STATUS.OPEN, index: true },
    priority: { type: String, enum: Object.values(TICKET_PRIORITY), default: TICKET_PRIORITY.MEDIUM },
    replies: { type: [replySchema], default: [] },
    resolvedAt: { type: Date, default: null },
  },
  { collection: 'support_tickets' }
);

supportTicketSchema.pre('validate', function () {
  if (!this.ticketNo) this.ticketNo = 'TKT-' + require('crypto').randomBytes(4).toString('hex').toUpperCase();
  if (!this.email && !this.mobile) throw new Error('Either email or mobile is required');
});

supportTicketSchema.plugin(auditPlugin);
module.exports = mongoose.model('SupportTicket', supportTicketSchema);
