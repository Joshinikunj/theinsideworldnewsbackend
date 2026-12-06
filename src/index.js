const express = require('express');
const createResource = require('./core/createResource');
const authRoutes = require('./auth/auth.routes');
const customRoutes = require('./custom/custom.routes');
const userController = require('./modules/user/user.controller');

const M = require('./models/_model_exports');

const router = express.Router();

const resource = (model, entityName, searchableFields = [], extra = {}) =>
  createResource({ model, entityName, options: { searchableFields }, ...extra }).router;

// ---- Custom user resource (apna controller + custom route) ----
const { router: userRoutes } = createResource({
  model: M.User,
  entityName: 'User',
  controller: userController,
  options: { searchableFields: ['name', 'email', 'mobile'] },
  auth: { create: false }, // register public
  customRoutes: (r, ctrl, { buildMiddlewares }) => {
    r.get('/search-by-email', ...buildMiddlewares('getById'), ctrl.findByEmail);
  },
});

const moduleRoutes = [
  { path: '/auth', route: authRoutes },
  { path: '/custom-api', route: customRoutes },
  { path: '/users', route: userRoutes },

  { path: '/sessions', route: resource(M.Sessions, 'Sessions', []) },
  // { path: '/flags', route: resource(M.Flag, 'Flag', ['flagKey', 'flagDescription']) }, 
  { path: '/activity-logs', route: resource(M.ActivityLog, 'ActivityLogs', []) },

];

moduleRoutes.forEach(({ path, route }) => router.use(path, route));

module.exports = router;
