const Joi = require('joi');

exports.validate = (schema, field = 'body') => (req, res, next) => {
  const { value, error } = schema.validate(req[field], { abortEarly: false });
  if (error) return next(error);
  req[field] = value;
  next();
};

exports.mealType = Joi.string().valid('Breakfast', 'Lunch', 'Dinner', 'Snack');
exports.date = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).custom((value, helpers) => {
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
    ? value : helpers.error('date.format', { format: 'YYYY-MM-DD' });
});
exports.ingredients = Joi.array().items(Joi.string().trim().max(200)).min(1).max(100).required();
exports.preferences = Joi.object({
  dietary: Joi.array().items(Joi.string().max(100)).max(30),
  allergies: Joi.array().items(Joi.string().max(100)).max(30),
}).unknown(true);
