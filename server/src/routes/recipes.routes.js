const router = require('express').Router();
const Joi = require('joi');
const { PrismaClient } = require('@prisma/client');
const { rateLimit } = require('express-rate-limit');
const asyncHandler = require('../utils/asyncHandler');
const { resolveProfile, resolveAccount } = require('../middleware/auth');
const { validate, ingredients } = require('../middleware/validate');
const ai = require('../services/openai.service');

const prisma = new PrismaClient();
const number = Joi.number().min(0).max(10000);
const text = (max) => Joi.string().trim().max(max);
const recipe = {
  name: text(250), prepTime: text(60), cookTime: text(60),
  servings: Joi.number().integer().min(1).max(100),
  difficulty: Joi.string().valid('Easy', 'Medium', 'Hard'),
  calories: number, protein: number, carbs: number, fat: number, fiber: number,
  tags: Joi.array().items(text(80)).max(30),
  ingredients: Joi.array().items(Joi.object({
    name: text(250).required(), amount: Joi.alternatives().try(text(80).allow(''), Joi.number()),
    unit: text(80).allow(''),
  })).max(150),
  steps: Joi.array().items(text(4000)).max(100),
  notes: text(4000).allow('', null),
  source: Joi.string().valid('MANUAL', 'AI_GENERATED', 'IMPORTED', 'Manual', 'AI Generated', 'Imported'),
  isFavorite: Joi.boolean(),
  savedAt: Joi.string().isoDate(),
};

function recipeData(body) {
  const { savedAt, ...data } = body;
  if (data.source) data.source = data.source.toUpperCase().replace(' ', '_');
  for (const key of ['calories', 'protein', 'carbs', 'fat', 'fiber']) {
    if (data[key] !== undefined) data[key] = Math.round(data[key]);
  }
  return data;
}

router.get('/', resolveAccount, validate(Joi.object({
  search: text(150), page: Joi.number().integer().min(1).max(100000).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  isFavorite: Joi.boolean(), difficulty: recipe.difficulty,
}).unknown(true), 'query'), asyncHandler(async (req, res) => {
  const { search, page, limit, isFavorite, difficulty } = req.query;
  const where = { userId: req.userId, isFavorite, difficulty };
  if (search) where.name = { contains: search, mode: 'insensitive' };
  const [data, total] = await prisma.$transaction([
    prisma.recipe.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit }),
    prisma.recipe.count({ where }),
  ]);
  res.json({ success: true, data, meta: { page, limit, total } });
}));

router.get('/:id', resolveAccount, asyncHandler(async (req, res) => {
  const data = await prisma.recipe.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!data) return res.status(404).json({ success: false, error: 'Recipe not found' });
  res.json({ success: true, data });
}));

router.post('/', resolveAccount, validate(Joi.object({
  ...recipe, name: recipe.name.required(), prepTime: recipe.prepTime.default('0 min'),
  cookTime: recipe.cookTime.default('0 min'), servings: recipe.servings.default(1),
  calories: number.default(0), protein: number.default(0), carbs: number.default(0), fat: number.default(0),
  ingredients: recipe.ingredients.default([]), steps: recipe.steps.default([]), tags: recipe.tags.default([]),
})), asyncHandler(async (req, res) => {
  const data = await prisma.recipe.create({ data: { ...recipeData(req.body), userId: req.userId } });
  res.status(201).json({ success: true, data });
}));

router.patch('/:id', resolveAccount, validate(Joi.object(recipe).min(1)), asyncHandler(async (req, res) => {
  const data = await prisma.recipe.update({
    where: { id: req.params.id, userId: req.userId }, data: recipeData(req.body),
  });
  res.json({ success: true, data });
}));

router.delete('/:id', resolveAccount, asyncHandler(async (req, res) => {
  await prisma.recipe.delete({ where: { id: req.params.id, userId: req.userId } });
  res.json({ success: true, data: null });
}));

router.post('/generate', rateLimit({ windowMs: 60_000, limit: 20 }), resolveProfile, validate(Joi.object({
  ingredients,
  mealType: Joi.string().max(50).allow(''),
  utensils: Joi.array().items(Joi.string().max(100)).max(50),
  time: Joi.alternatives().try(Joi.number().min(1).max(1440), Joi.string().max(50)),
  skill: Joi.string().max(50),
  chefMode: Joi.string().max(50),
  style: Joi.string().max(50),
  language: Joi.string().valid('en', 'vi'),
})), asyncHandler(async (req, res) => {
  const { ingredients, mealType, utensils, time, skill, chefMode, style, language } = req.body;

  let result;
  if (style === 'vietnamese_meal') {
    result = await ai.generateVietnameseMeal({
      ingredients,
      mealType: mealType || undefined,
      servings: 2,
      language: language || 'vi',
    }, req.user);
  } else {
    result = await ai.generateRecipe({
      ingredients,
      mealType,
      utensils,
      time,
      skill,
      chefMode,
      language: language || 'vi',
    }, req.user);
  }

  res.json({ success: true, data: result });
}));

module.exports = router;