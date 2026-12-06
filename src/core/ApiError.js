/**
 * Standardized operational error class.
 * Throw this anywhere (repository/service/controller) and the global
 * error handler will format it consistently.
 */
class ApiError extends Error {
  constructor(statusCode, message, isOperational = true, details = null, stack = '') {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational; // false = programming/unknown error
    this.details = details; // validation errors, field-level info, etc.

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  static badRequest(message, details) {
    return new ApiError(400, message, true, details);
  }
  static unauthorized(message = 'Unauthorized') {
    return new ApiError(401, message);
  }
  static forbidden(message = 'Forbidden') {
    return new ApiError(403, message);
  }
  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }
  static conflict(message = 'Conflict', details) {
    return new ApiError(409, message, true, details);
  }
  static internal(message = 'Internal server error') {
    return new ApiError(500, message, false);
  }
}

module.exports = ApiError;
