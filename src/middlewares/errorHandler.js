const httpStatus = require('http-status');
const mongoose = require('mongoose');
const ApiError = require('../core/ApiError');
const logger = require('../config/logger');
const env = require('../config/env');


function errorConverter(err, req, res, next) {
  let error = err;

  if (!(error instanceof ApiError)) {
    if (error instanceof mongoose.Error.ValidationError) {
      const details = Object.values(error.errors).map((e) => e.message);
      error = ApiError.badRequest('Validation failed', details);
    } else if (error instanceof mongoose.Error.CastError) {
      error = ApiError.badRequest(`Invalid ${error.path}: ${error.value}`);
    } else if (error.code === 11000) {
      const field = Object.keys(error.keyValue || {})[0];
      error = ApiError.conflict(`Duplicate value for field: ${field}`);
    } else {
      const statusCode = error.statusCode || httpStatus.INTERNAL_SERVER_ERROR;
      error = new ApiError(statusCode, error.message || 'Internal server error', false, null, error.stack);
    }
  }

  next(error);
}

/** Final error handler — always the last middleware */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let { statusCode, message } = err;

  if (env.nodeEnv === 'production' && !err.isOperational) {
    statusCode = httpStatus.INTERNAL_SERVER_ERROR;
    message = 'Internal server error';
  }

  if (!err.isOperational) {
    logger.error(err.stack || err.message);
  } else {
    logger.warn(`${statusCode} - ${message}`);
  }

  const response = {
    success: false,
    statusCode,
    message,
    ...(err.details ? { details: err.details } : {}),
    ...(env.nodeEnv === 'development' ? { stack: err.stack } : {}),
  };

  res.status(statusCode).json(response);
}

module.exports = { errorConverter, errorHandler };
