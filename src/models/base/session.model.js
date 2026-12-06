const mongoose = require('mongoose');
const auditPlugin = require('../../plugins/auditPlugin');

/**
 * A Session = one logged-in device for one user.
 * We never store the raw refresh token — only its SHA-256 hash.
 * This collection is the single source of truth for:
 *   - "which devices is this user logged in on"
 *   - refresh token validation + rotation
 *   - logout (single device / all devices)
 *   - max-device enforcement
 */
const sessionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },

        // Client-generated stable device identifier (UUID persisted on device/browser).
        // Flutter: use e.g. `device_info_plus` + a locally persisted UUID as fallback.
        deviceId: {
            type: String,
            required: true,
        },

        // Human-readable metadata, purely informational (shown in "manage devices" UI)
        deviceName: { type: String, default: 'Unknown device' }, // e.g. "iPhone 14 Pro" or "Chrome on Windows"
        platform: { type: String, enum: ['ios', 'android', 'web', 'other'], default: 'other' },
        ip: { type: String },
        userAgent: { type: String },

        // SHA-256 hash of the current valid refresh token for this session.
        // Rotated every time /refresh is called.
        refreshTokenHash: {
            type: String,
            required: true,
            index: true,
        },

        // Hash of the PREVIOUS refresh token, kept briefly to detect replay/theft.
        // If a client ever presents this old hash again, we know the token was
        // stolen/leaked (since rotation should've made it dead) -> revoke everything.
        previousRefreshTokenHash: {
            type: String,
            default: null,
        },

        refreshTokenExpiresAt: {
            type: Date,
            required: true,
        },

        lastUsedAt: {
            type: Date,
            default: Date.now,
        },

        revoked: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

sessionSchema.plugin(auditPlugin);

// One session per (userId, deviceId) — logging in again from the same device
// updates the existing session instead of creating a duplicate.
sessionSchema.index({ userId: 1, deviceId: 1 }, { unique: true });

// TTL cleanup: MongoDB auto-deletes expired sessions after they expire.
sessionSchema.index({ refreshTokenExpiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Session', sessionSchema);