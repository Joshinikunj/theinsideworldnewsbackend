const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const {
    ACCESS_TOKEN_SECRET,
    ACCESS_TOKEN_TTL = '30d',
    // ACCESS_TOKEN_TTL = '15m',
    REFRESH_TOKEN_TTL_DAYS = 30,
} = process.env;

if (!ACCESS_TOKEN_SECRET) {
    throw new Error('ACCESS_TOKEN_SECRET is not set in env');
}

/**
 * ACCESS TOKEN — short-lived JWT, stateless.
 * Contains just enough to authorize a request without hitting the DB.
 */
function signAccessToken({ userId, deviceId }) {
    return jwt.sign(
        { sub: userId, deviceId, type: 'access' },
        ACCESS_TOKEN_SECRET,
        { expiresIn: ACCESS_TOKEN_TTL }
    );
}

function verifyAccessToken(token) {
    return jwt.verify(token, ACCESS_TOKEN_SECRET); // throws if invalid/expired
}

/**
 * REFRESH TOKEN — opaque random string, NOT a JWT.
 * Why opaque instead of JWT? Because it must be revocable/rotatable by
 * looking it up in the DB — a stateless JWT refresh token can't be
 * invalidated early without extra infra (blacklist), which defeats the point.
 *
 * We return the RAW token to the client (once) and store only its hash.
 */
function generateRefreshToken() {
    const raw = crypto.randomBytes(64).toString('hex');
    const hash = hashRefreshToken(raw);
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
    return { raw, hash, expiresAt };
}

function hashRefreshToken(rawToken) {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
}

module.exports = {
    signAccessToken,
    verifyAccessToken,
    generateRefreshToken,
    hashRefreshToken,
};