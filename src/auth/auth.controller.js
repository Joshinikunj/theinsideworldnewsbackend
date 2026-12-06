const bcrypt = require('bcryptjs');
const User = require('../models/base/user.model');
const Session = require('../models/base/session.model');
const ApiResponse = require('../core/ApiResponse');
const {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} = require('./tokens');

const MAX_ACTIVE_DEVICES = parseInt(process.env.MAX_ACTIVE_DEVICES || '5', 10);

/**
 * Error helper: keeps the machine-readable error code inside `data.error`
 * so clients can still switch on it, while the envelope stays the same.
 */
function fail(res, statusCode, code, message) {
  return new ApiResponse(statusCode, { error: code }, message).send(res);
}

function toPublicSession(session) {
  return {
    id: session._id,
    deviceId: session.deviceId,
    deviceName: session.deviceName,
    platform: session.platform,
    ip: session.ip,
    lastUsedAt: session.lastUsedAt,
    createdAt: session.createdAt,
    isCurrent: undefined, // filled in by caller when relevant
  };
}

/**
 * POST /auth/login
 * body: { identifier (email or mobile), password, deviceId, deviceName, platform }
 */
async function login(req, res) {
  const { identifier, password, deviceId, deviceName, platform } = req.body;

  if (!identifier || !password || !deviceId) {
    return fail(res, 400, 'MISSING_FIELDS', 'email, password, deviceId are required');
  }

  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  let query;

  if (isEmail) {
    query = {
      email: identifier.toLowerCase(),
    };
  } else {
    const normalizedMobile = identifier.replace(/\D/g, '');
    query = {
      mobile: normalizedMobile,
    };
  }
  const user = await User.findOne(query).select('+passwordHash');
  if (!user) {
    return fail(res, 401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) {
    return fail(res, 401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { lastLoginAt: new Date() } }
  );

  // --- Max device enforcement ---
  const existingSessionForThisDevice = await Session.findOne({ userId: user._id, deviceId, revoked: false });

  let autoLoggedOutDevice = null;

  if (!existingSessionForThisDevice) {
    const activeCount = await Session.countDocuments({ userId: user._id, revoked: false });

    if (activeCount >= MAX_ACTIVE_DEVICES) {
      // Limit reached: sabse purana (least recently used) active session nikal ke revoke karo
      const oldestSession = await Session.findOne({ userId: user._id, revoked: false })
        .sort({ lastUsedAt: 1 }); // ascending -> sabse purana pehle

      if (oldestSession) {
        oldestSession.revoked = true;
        await oldestSession.save();
        autoLoggedOutDevice = toPublicSession(oldestSession);
      }
    }
  }

  const { raw: refreshTokenRaw, hash: refreshTokenHash, expiresAt } = generateRefreshToken();

  const session = await Session.findOneAndUpdate(
    { userId: user._id, deviceId },
    {
      userId: user._id,
      deviceId,
      deviceName: deviceName || 'Unknown device',
      platform: platform || 'other',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      refreshTokenHash,
      previousRefreshTokenHash: null,
      refreshTokenExpiresAt: expiresAt,
      lastUsedAt: new Date(),
      revoked: false,
    },
    { upsert: true, new: true }
  );

  const accessToken = signAccessToken({ userId: user._id.toString(), deviceId });

  return new ApiResponse(
    200,
    {
      accessToken,
      refreshToken: refreshTokenRaw,
      expiresIn: 15 * 60, // seconds, matches ACCESS_TOKEN_TTL — adjust if you change TTL
      user: { id: user._id, email: user.email, name: user.name },
      sessionId: session._id,
      ...(autoLoggedOutDevice && { autoLoggedOutDevice }),
    },
    'Login successful'
  ).send(res);
}

/**
 * POST /auth/refresh
 * body: { refreshToken, deviceId }
 * Rotates the refresh token every call. Detects reuse of a dead token as theft.
 */
async function refresh(req, res) {
  const { refreshToken, deviceId } = req.body;
  if (!refreshToken || !deviceId) {
    return fail(res, 400, 'MISSING_FIELDS', 'refreshToken and deviceId are required');
  }

  // const incomingHash = hashRefreshToken(refreshToken);
  // const session = await Session.findOne({ deviceId, revoked: false });

  const incomingHash = hashRefreshToken(refreshToken);
  const session = await Session.findOne({
    deviceId,
    revoked: false,
    $or: [
      { refreshTokenHash: incomingHash },
      { previousRefreshTokenHash: incomingHash },
    ],
  });

  if (!session) {
    return fail(res, 401, 'SESSION_NOT_FOUND', 'Please log in again');
  }

  // --- Reuse / theft detection ---
  // If the presented token matches the PREVIOUS (already-rotated-away) hash,
  // someone is replaying a stolen refresh token. Nuke all sessions for this user.
  if (session.previousRefreshTokenHash && incomingHash === session.previousRefreshTokenHash) {
    await Session.updateMany({ userId: session.userId }, { revoked: true });
    return fail(
      res,
      401,
      'REFRESH_TOKEN_REUSED',
      'Security alert: token reuse detected. All sessions have been logged out. Please log in again.'
    );
  }

  if (incomingHash !== session.refreshTokenHash) {
    return fail(res, 401, 'INVALID_REFRESH_TOKEN', 'Please log in again');
  }

  if (session.refreshTokenExpiresAt < new Date()) {
    return fail(res, 401, 'REFRESH_TOKEN_EXPIRED', 'Please log in again');
  }

  // --- Rotate ---
  const { raw: newRefreshRaw, hash: newRefreshHash, expiresAt } = generateRefreshToken();

  session.previousRefreshTokenHash = session.refreshTokenHash;
  session.refreshTokenHash = newRefreshHash;
  session.refreshTokenExpiresAt = expiresAt;
  session.lastUsedAt = new Date();
  await session.save();

  const accessToken = signAccessToken({ userId: session.userId.toString(), deviceId });

  return new ApiResponse(
    200,
    {
      accessToken,
      refreshToken: newRefreshRaw,
      expiresIn: 15 * 60,
    },
    'Token refreshed'
  ).send(res);
}

/**
 * POST /auth/logout
 * body: { deviceId }  -- logs out the CURRENT device only
 * Requires authenticate middleware (req.user set)
 */
async function logout(req, res) {
  const { deviceId } = req.body;
  const targetDeviceId = deviceId || req.user.deviceId;

  await Session.updateOne(
    { userId: req.user.id, deviceId: targetDeviceId },
    { revoked: true }
  );

  return new ApiResponse(200, null, 'Logged out').send(res);
}

/**
 * POST /auth/logout-device
 * body: { sessionId }  -- logs out a SPECIFIC other device (from "manage devices" screen)
 */
async function logoutDevice(req, res) {
  const { sessionId } = req.body;
  if (!sessionId) {
    return fail(res, 400, 'MISSING_FIELDS', 'sessionId is required');
  }

  const result = await Session.updateOne(
    { _id: sessionId, userId: req.user.id },
    { revoked: true }
  );

  if (result.matchedCount === 0) {
    return fail(res, 404, 'SESSION_NOT_FOUND', 'Session not found');
  }

  return new ApiResponse(200, null, 'Device logged out').send(res);
}

/**
 * POST /auth/logout-all
 * Logs out every device for the current user (e.g. "logout everywhere" / password change)
 */
async function logoutAll(req, res) {
  await Session.updateMany({ userId: req.user.id }, { revoked: true });
  return new ApiResponse(200, null, 'Logged out from all devices').send(res);
}

/**
 * GET /auth/sessions
 * List active devices so the user can manage them (and free up a slot if maxed out)
 */
async function listSessions(req, res) {
  const sessions = await Session.find({ userId: req.user.id, revoked: false }).sort({ lastUsedAt: -1 });
  const result = sessions.map((s) => ({
    ...toPublicSession(s),
    isCurrent: s.deviceId === req.user.deviceId,
  }));
  return new ApiResponse(
    200,
    { sessions: result },
    'Sessions fetched',
    { count: result.length }
  ).send(res);
}

module.exports = { login, refresh, logout, logoutDevice, logoutAll, listSessions };