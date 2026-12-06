// const Joi = require('joi');

// // const create = {
// //   body: Joi.object({
// //     name: Joi.string().min(2).max(100).required(),
// //     email: Joi.string().email().required(),
// //     role: Joi.string().valid('admin', 'manager', 'user'),
// //   }),
// // };

// const update = {
//   params: Joi.object({ id: Joi.string().hex().length(24).required() }),
//   body: Joi.object({
//     name: Joi.string().min(2).max(100),
//     email: Joi.string().email(),
//     role: Joi.string().valid('admin', 'manager', 'user'),
//     isActive: Joi.boolean(),
//   }).min(1),
// };

// const getById = {
//   params: Joi.object({ id: Joi.string().hex().length(24).required() }),
// };

// const createMany = {
//   body: Joi.object({
//     items: Joi.array().items(
//       Joi.object({
//         name: Joi.string().min(2).max(100).required(),
//         email: Joi.string().email().required(),
//         role: Joi.string().valid('admin', 'manager', 'user'),
//       })
//     ).min(1).required(),
//   }),
// };

// module.exports = { create, update, getById, createMany };
