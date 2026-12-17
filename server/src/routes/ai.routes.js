const router = require('express').Router();
const Joi = require('joi');
const fs = require('node:fs/promises');
const { rateLimit } = require("express-rate-limit");
const asyncHandler = require('../utils/asyncHandler');
const { uploadCalories, uploadPantry } = require('../middleware/upload');
const { resolveProfile } = require('../middleware/auth');
const { validate, mealType, ingredients, preferences, date } = require('../middleware/validate');
const ai = require('../services/openai.service');
const { mondayOf } = require('../utils/calendar');

router.use(rateLimit({ windowMs: 60_000, limit: 20 }));
router.use(resolveProfile);

function analyze(method, folder) {
  return asyncHandler(async (req, res) => {
    if (!req.file) return res.status(400).json({ success: false, error: 'Image file is required' });
    try {
      const { value, error } = Joi.object({
        mode: Joi.string().valid('vietnamese-meal'),
      }).validate(req.body);
      if (error) throw error;
      const image = await fs.readFile(req.file.path);
      const result = await method(image, req.file.mimetype, req.user, value.mode);
      result.imageUrl = `/uploads/${folder}/${req.file.filename}`;
      res.json({ success: true, data: result });
    } catch (error) {
      await fs.unlink(req.file.path).catch(() => {});
      throw error;
    }
  });
}

router.post('/analyze-food', uploadCalories.single('image'), analyze(ai.analyzeFoodImage, 'calories'));
router.post('/scan-receipt', uploadPantry.single('image'), analyze(ai.analyzeReceiptImage, 'pantry'));

router.post('/generate-vietnamese-meal', validate(Joi.object({
  ingredients, mealType: mealType.empty(''), servings: Joi.number().integer().min(1).max(30),
  preferences, language: Joi.string().valid('en', 'vi'),
})), asyncHandler(async (req, res) => {
  res.json({ success: true, data: await ai.generateVietnameseMeal(req.body, req.user) });
}));

router.post('/suggest-meal-plan', validate(Joi.object({
  pantryItems: Joi.array().items(Joi.object({ name: Joi.string().max(200).required() }).unknown(true)).max(250),
  preferences, existingPlan: Joi.object().unknown(true),
  familySize: Joi.number().integer().min(1).max(30), weekStart: date,
})), asyncHandler(async (req, res) => {
  const params = {
    pantryItems: [], preferences: {}, existingPlan: {}, familySize: req.user?.familySize,
    weekStart: mondayOf(new Date()).toISOString().slice(0, 10), ...req.body,
  };
  res.json({ success: true, data: await ai.generateWeeklyMealPlan(params, req.user) });
}));

module.exports = router;
