/**
 * Wraps async route handlers so thrown/rejected errors
 * are forwarded to Express's error middleware automatically.
 * Eliminates repetitive try/catch in every controller.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
