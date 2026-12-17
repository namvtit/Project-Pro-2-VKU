const router = require('express').Router();
const Joi = require('joi');
const { exportNutritionFhir } = require('../controllers/export.controller');
const { validate } = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');

const query = Joi.object({ days: Joi.string().valid('7', '30', '90').default('30') });

router.get('/fhir', validate(query, 'query'), asyncHandler(exportNutritionFhir));

module.exports = router;
