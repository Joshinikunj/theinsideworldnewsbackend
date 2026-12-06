const mongoose = require('mongoose');
const { Schema } = mongoose;

const activityLogSchema = new Schema(
    {
        entityType: {
            type: String,
            required: true,
            index: true,
        },

        entityId: {
            type: Schema.Types.ObjectId,
            required: true,
            index: true,
        },

        entityLabel: {
            type: String,
            default: null,
        },

        action: {
            type: String,
            enum: ['CREATE', 'UPDATE', 'DELETE', 'RESTORE'],
            required: true,
            index: true,
        },

        changes: [
            {
                _id: false,
                field: { type: String, required: true },
                oldValue: { type: Schema.Types.Mixed, default: null },
                newValue: { type: Schema.Types.Mixed, default: null },
            },
        ],

        performedBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            default: null,
            index: true,
        },

        performedAt: {
            type: Date,
            default: Date.now,
            index: true,
        },

        meta: {
            type: Schema.Types.Mixed,
            default: null,
        },
    },
    {
        collection: 'activity_logs',
        versionKey: false,
    }
);

// Common query: kisi entity ki history, latest first
activityLogSchema.index({ entityType: 1, entityId: 1, performedAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);