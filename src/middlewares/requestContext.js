const { AsyncLocalStorage } = require('async_hooks');

// One instance per process. Holds a fresh store per request.
const als = new AsyncLocalStorage();

/**
 * Wrap a request's lifecycle with a context store.
 * Call this ONCE, right after authenticate() sets req.user.
 */
function runWithContext(store, callback) {
  als.run(store, callback);
}

/**
 * Express middleware: binds { userId, deviceId } to this request's
 * async context so anything downstream (services, mongoose hooks,
 * loggers) can read it without req being passed around.
 */
function bindUserContext(req, res, next) {
  const store = {
    userId: req.user ? req.user.id : null,
    deviceId: req.user ? req.user.deviceId : null,
  };
  als.run(store, next);
}

function getStore() {
  return als.getStore();
}

function getCurrentUserId() {
  const store = als.getStore();
  return store ? store.userId : null;
}

function getCurrentDeviceId() {
  const store = als.getStore();
  return store ? store.deviceId : null;
}

module.exports = {
  runWithContext,
  bindUserContext,
  getStore,
  getCurrentUserId,
  getCurrentDeviceId,
};