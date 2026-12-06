// const httpStatus = require('http-status');
// const ApiResponse = require('../core/ApiResponse');
// const { verifyAccessToken } = require('./tokens');
// const { bindUserContext } = require('../middlewares/requestContext');

// /**
//  * Protects routes. Expects: Authorization: Bearer <access_token>
//  * On success attaches req.user = { id, deviceId }
//  */
// function authenticate(req, res, next) {
//   const header = req.headers.authorization || '';
//   const [scheme, token] = header.split(' ');
//   if (scheme !== 'Bearer' || !token) {
//     return new ApiResponse(httpStatus.UNAUTHORIZED, "MISSING_TOKEN", `Access token required`).send(res);
//   }

//   try {
//     const payload = verifyAccessToken(token);
//     req.user = { id: payload.sub, deviceId: payload.deviceId };
//     // next();
//     return bindUserContext(req, res, next);
//   } catch (err) {
//     if (err.name === 'TokenExpiredError') {
//       return new ApiResponse(httpStatus.UNAUTHORIZED, "ACCESS_TOKEN_EXPIRED", `Use refresh token to get a new access token`).send(res);
//     }
//     return new ApiResponse(httpStatus.UNAUTHORIZED, err, `Invalid access token`).send(res);
//   }
// }

// module.exports = authenticate;




const httpStatus = require('http-status');
const ApiResponse = require('../core/ApiResponse');
const Session = require('../models/base/session.model');
const { verifyAccessToken } = require('./tokens');
const { bindUserContext } = require('../middlewares/requestContext');

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return new ApiResponse(httpStatus.UNAUTHORIZED, { error: 'MISSING_TOKEN' }, 'Access token required').send(res);
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return new ApiResponse(httpStatus.UNAUTHORIZED, { error: 'ACCESS_TOKEN_EXPIRED' }, 'Use refresh token to get a new access token').send(res);
    }
    return new ApiResponse(httpStatus.UNAUTHORIZED, { error: 'INVALID_ACCESS_TOKEN' }, 'Invalid access token').send(res);
  }

  try {
    // Session abhi bhi active hai ya nahi?
    const session = await Session.findOne({
      userId: payload.sub,
      deviceId: payload.deviceId,
      revoked: false,
    }).select('_id').lean();

    if (!session) {
      return new ApiResponse(httpStatus.UNAUTHORIZED, { error: 'SESSION_REVOKED' }, 'Session ended. Please log in again').send(res);
    }

    req.user = { id: payload.sub, deviceId: payload.deviceId };
    return bindUserContext(req, res, next);
  } catch (err) {
    return next(err);
  }
}

module.exports = authenticate;