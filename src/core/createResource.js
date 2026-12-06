const express = require('express');
const BaseController = require('./BaseController');
const validate = require('../middlewares/validate');
const authenticate = require('../auth/authenticate');

/**
 * createResource
 * ---------------
 * Model do, poora Controller + Router mil jaayega — bina koi
 * extra file banaye. Agar business logic chahiye, apna custom
 * controller (BaseController extend kiya hua) pass kar do.
 *
 * ── AUTH (default: ON sab routes pe) ──────────────────────────
 *   auth: true                         -> sab routes protected (default, kuch mat likho)
 *   auth: false                        -> is poore resource pe auth hi nahi lagega
 *   auth: { getById: false, query: false } -> sirf ye routes public, baaki sab protected
 *
 * ── EXTRA MIDDLEWARES ─────────────────────────────────────────
 *   middlewares: { create: [uploadMw], bulkUpdate: [adminOnly] }  // route-specific
 *   globalMiddlewares: [requestLogger, someCommonMw]              // is resource ke sab routes pe
 *
 * Route keys (auth / middlewares object ke liye use karo):
 *   'createMany' | 'bulkUpdate' | 'removeMany' | 'create' | 'query' | 'getById' | 'update' | 'remove'
 *
 * ── USAGE ──────────────────────────────────────────────────────
 * Simple (auth default ON, kuch extra nahi):
 *   const { router } = createResource({ model: AddressModel, entityName: 'Address' });
 *
 * Auth poora off (public resource jaise Country/State/City):
 *   const { router } = createResource({ model: countryModel, entityName: 'Country', auth: false });
 *
 * Granular auth (kuch routes public, baaki protected):
 *   const { router } = createResource({
 *     model: UserModel,
 *     entityName: 'User',
 *     auth: { getById: false, query: false },  // in dono pe login zaroori nahi
 *   });
 *
 * Extra middleware laga ke (upload, rate-limit, role-check, etc.):
 *   const { router } = createResource({
 *     model: UserModel,
 *     entityName: 'User',
 *     middlewares: {
 *       create: [uploadMiddleware],
 *       bulkUpdate: [requireRole('admin')],
 *     },
 *     globalMiddlewares: [requestLogger],
 *   });
 *
 * Custom controller + custom routes wala full usage:
 *   const { router } = createResource({
 *     model: UserModel,
 *     entityName: 'User',
 *     controller: userController,
 *     validation: userValidation,
 *     auth: { getById: false },
 *     customRoutes: (router, ctrl, { buildMiddlewares }) => {
 *       // custom route bhi wahi auth/middleware pattern follow kar sakta hai
 *       router.get('/search-by-email', ...buildMiddlewares('getById'), ctrl.findByEmail);
 *     },
 *   });
 */
function createResource({
    model,
    entityName = 'Resource',
    options = {},
    validation = {},
    controller,
    customRoutes,
    auth = true,
    middlewares = {},        // route-specific extra middlewares
    globalMiddlewares = [],  // is resource ke sab routes pe common middlewares
}) {
    // Agar custom controller diya hai to wahi use karo, warna plain BaseController bana do
    const ctrl = controller || new BaseController(model, entityName, options);

    const router = express.Router();

    const noop = (req, res, next) => next();
 
    const isAuthEnabled = (routeKey) => {
        if (typeof auth === 'boolean') return auth;
        if (auth && typeof auth === 'object') {
            return auth[routeKey] !== undefined ? auth[routeKey] : true;
        }
        return true;
    };

    // order: globalMiddlewares -> auth -> route-specific middlewares -> validation
    const buildMiddlewares = (routeKey, validationSchema) => {
        const chain = [...globalMiddlewares];

        if (isAuthEnabled(routeKey)) chain.push(authenticate);
        if (middlewares[routeKey]) chain.push(...[].concat(middlewares[routeKey]));
        if (validationSchema) chain.push(validate(validationSchema));

        return chain.length ? chain : [noop];
    };

    if (customRoutes) customRoutes(router, ctrl, { buildMiddlewares, authenticate });

    // ---- Bulk ops ----
    router.post('/bulk', ...buildMiddlewares('createMany', validation.createMany), ctrl.createMany);
    router.patch('/bulk', ...buildMiddlewares('bulkUpdate', validation.bulkUpdate), ctrl.bulkUpdate);
    router.delete('/bulk', ...buildMiddlewares('removeMany', validation.removeMany), ctrl.removeMany);

    // ---- Collection ----
    router.post('/', ...buildMiddlewares('create', validation.create), ctrl.create);
    router.post('/query', ...buildMiddlewares('query', validation.query), ctrl.query);

    // ---- Single record ----
    router.get('/:id', ...buildMiddlewares('getById', validation.getById), ctrl.getById);
    router.patch('/:id', ...buildMiddlewares('update', validation.update), ctrl.update);
    router.delete('/:id', ...buildMiddlewares('remove', validation.getById), ctrl.remove);

    return { router, controller: ctrl };
}

module.exports = createResource;
 
