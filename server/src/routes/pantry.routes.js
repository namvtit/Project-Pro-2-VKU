// server/src/routes/pantry.routes.js
// Pantry item CRUD + grocery scanning endpoints.
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { PrismaClient } = require('@prisma/client');
const Joi = require('joi');
const { validate } = require('../middleware/validate');
const prisma = new PrismaClient();

const fields = {
  name: Joi.string().trim().max(250),
  category: Joi.string().valid('Proteins', 'Vegetables', 'Fruits', 'Dairy', 'Grains', 'OilsAndCondiments', 'Spices', 'Other'),
  quantity: Joi.number().positive().max(100000),
  unit: Joi.string().trim().max(80),
  expiry: Joi.date().iso(),
};


// List all pantry items
router.get('/', asyncHandler(async (req, res) => {
  const { category, search } = req.query;

  const where = { userId: req.userId };
  if (category && category !== 'All') {
    where.category = category;
  }
  if (search) {
    where.name = { contains: search };
  }

  const items = await prisma.pantryItem.findMany({
    where,
    orderBy: { createdAt: 'desc' },
  });

  res.json({ success: true, data: items });
}));

// Get pantry stats
router.get('/stats', asyncHandler(async (req, res) => {
  const items = await prisma.pantryItem.findMany({ where: { userId: req.userId } });
  const now = new Date();
  const threeDays = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  const expiringSoon = items.filter((i) => new Date(i.expiry) <= threeDays && new Date(i.expiry) >= now).length;
  const expired = items.filter((i) => new Date(i.expiry) < now).length;

  res.json({
    success: true,
    data: { total: items.length, expiringSoon, expired },
  });
}));

// Add a pantry item
router.post('/', validate(Joi.object({ ...fields, name: fields.name.required(), expiry: fields.expiry.required() })), asyncHandler(async (req, res) => {
  const { name, category, quantity, unit, expiry } = req.body;
  const item = await prisma.pantryItem.create({
    data: {
      userId: req.userId,
      name,
      category: category || 'Other',
      quantity: quantity || 1,
      unit: unit || 'pieces',
      expiry: new Date(expiry),
    },
  });
  res.status(201).json({ success: true, data: item });
}));

// Bulk add pantry items (from receipt scanning)
router.post('/bulk', validate(Joi.object({
  items: Joi.array().items(Joi.object({
    ...fields, name: fields.name.required(),
    estimatedExpiryDays: Joi.number().integer().min(0).max(3650),
  })).min(1).max(150).required(),
})), asyncHandler(async (req, res) => {
  const data = await prisma.pantryItem.createManyAndReturn({
    data: req.body.items.map(({ estimatedExpiryDays, expiry, ...item }) => ({
      category: 'Other', quantity: 1, unit: 'pieces', ...item, userId: req.userId,
      expiry: expiry ?? new Date(Date.now() + (estimatedExpiryDays ?? 7) * 86400000),
    })),
  });
  res.status(201).json({ success: true, data });
}));

// Update a pantry item
router.patch('/:id', validate(Joi.object(fields).min(1)), asyncHandler(async (req, res) => {
  const item = await prisma.pantryItem.updateMany({
    where: { id: req.params.id, userId: req.userId },
    data: req.body,
  });
  if (item.count === 0) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }
  const updated = await prisma.pantryItem.findUnique({ where: { id: req.params.id } });
  res.json({ success: true, data: updated });
}));

// Delete a pantry item
router.delete('/:id', asyncHandler(async (req, res) => {
  const item = await prisma.pantryItem.deleteMany({
    where: { id: req.params.id, userId: req.userId },
  });
  if (item.count === 0) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }
  res.json({ success: true, data: null });
}));

module.exports = router;