const ApiError = require('../core/ApiError');

/**
 * Generic Joi-schema validation middleware.
 * Usage: router.post('/', validate(userValidation.create), controller.create)
 *
 * schema shape: { body: JoiSchema, params: JoiSchema, query: JoiSchema }
 */
function validate(schema) {
  return (req, res, next) => {
    const toValidate = ['body', 'params', 'query'].filter((key) => schema[key]);
    const errors = [];

    toValidate.forEach((key) => {
      const { error, value } = schema[key].validate(req[key], {
        abortEarly: false,
        stripUnknown: true,
      });
      if (error) {
        errors.push(...error.details.map((d) => d.message));
      } else {
        req[key] = value;
      }
    });

    if (errors.length) {
      return next(ApiError.badRequest('Validation error', errors));
    }
    return next();
  };
}

module.exports = validate;
