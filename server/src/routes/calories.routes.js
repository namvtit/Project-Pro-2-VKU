const router = require('express').Router();
const Joi = require('joi');
const { PrismaClient } = require('@prisma/client');
const { validate, mealType, date } = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const { mondayOf } = require('../utils/calendar');
const prisma = new PrismaClient();

const today = () => new Date().toISOString().slice(0, 10);
const dateQuery = validate(Joi.object({ date, from: date, to: date }).and('from', 'to').without('date', ['from', 'to']), 'query');
const serialize = (entry) => ({ ...entry, date: entry.date.toISOString().slice(0, 10) });
const calories = async (req) => {
  const { from, to, date: day } = req.query;
  const range = from ? { gte: new Date(from), lte: new Date(to) } : new Date(day || today());
  return (await prisma.calorieEntry.findMany({
    where: { userId: req.userId, date: range }, orderBy: { createdAt: 'desc' },
  })).map(serialize);
};

router.get('/', dateQuery, asyncHandler(async (req, res) => {
  res.json({ success: true, data: await calories(req) });
}));

router.get('/summary', dateQuery, asyncHandler(async (req, res) => {
  const entries = await calories(req);
  const totals = Object.fromEntries(['calories', 'protein', 'carbs', 'fat'].map((key) =>
    [key, entries.reduce((sum, entry) => sum + entry[key], 0)]));
  const calorieGoal = req.user.calorieGoal;
  res.json({ success: true, data: {
    totals, entries, calorieGoal, remaining: Math.max(0, calorieGoal - totals.calories),
  } });
}));

const macro = Joi.number().min(0).max(10000).default(0);
router.post('/', validate(Joi.object({
  clientId: Joi.string().guid(),
  date, mealType: mealType.default('Snack'),
  foodName: Joi.string().trim().max(250).required(),
  quantity: Joi.number().positive().max(100000).default(1),
  unit: Joi.string().trim().max(150).default('serving'),
  calories: macro.integer(), protein: macro, carbs: macro, fat: macro,
  fromPhoto: Joi.boolean().default(false), autoLog: Joi.boolean().default(false),
})), asyncHandler(async (req, res) => {
  const { clientId, date: day, autoLog, ...fields } = req.body;
  const userId = req.userId;
  const entryDate = new Date(day || today());
  let entry;
  try {
    entry = await prisma.$transaction(async (tx) => {
      const data = { ...fields, date: entryDate, userId };
      const created = await tx.calorieEntry.create({ data: clientId ? { ...data, id: clientId } : data });
      if (autoLog || fields.fromPhoto) {
        const weekday = entryDate.getUTCDay();
        const weekStart = mondayOf(entryDate);
        const slotKey = { userId, weekStart, day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday], mealType: fields.mealType };
        const slot = await tx.mealSlot.upsert({
          where: { userId_weekStart_day_mealType: slotKey },
          create: { ...slotKey, synced: true }, update: { synced: true },
        });
        await tx.mealSlotDish.create({ data: {
          mealSlotId: slot.id, customName: created.foodName, calories: created.calories,
          protein: Math.round(created.protein), carbs: Math.round(created.carbs),
          fat: Math.round(created.fat), sortOrder: 0,
        } });
      }
      return created;
    });
  } catch (error) {
    if (!clientId || error.code !== 'P2002') throw error;
    entry = await prisma.calorieEntry.findFirst({ where: { id: clientId, userId } });
    if (!entry) throw error;
  }
  res.status(201).json({ success: true, data: serialize(entry) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const entry = await prisma.calorieEntry.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  if (!entry.count) return res.status(404).json({ success: false, error: 'Entry not found' });
  res.json({ success: true, data: null });
}));

module.exports = router;
