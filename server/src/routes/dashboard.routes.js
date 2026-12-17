// server/src/routes/dashboard.routes.js
// Dashboard stats — aggregated overview of all modules.
const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const { PrismaClient } = require('@prisma/client');
const { mondayOf } = require('../utils/calendar');
const prisma = new PrismaClient();


router.get('/stats', asyncHandler(async (req, res) => {
  const userId = req.userId;
  const today = new Date().toISOString().split('T')[0];

  // Run all queries in parallel
  const [recipesCount, pantryCount, mealSlotsCount, todayEntries, expiringItems] =
    await Promise.all([
      prisma.recipe.count({ where: { userId } }),
      prisma.pantryItem.count({ where: { userId } }),
      prisma.mealSlot.count({
        where: {
          userId,
          weekStart: {
            gte: mondayOf(new Date()),
          },
        },
      }),
      prisma.calorieEntry.findMany({ where: { userId, date: new Date(today) } }),
      prisma.pantryItem.findMany({
        where: {
          userId,
          expiry: {
            gte: new Date(),
            lte: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          },
        },
      }),
    ]);

  const todayCalories = todayEntries.reduce((sum, e) => sum + e.calories, 0);

  res.json({
    success: true,
    data: {
      recipesCreated: recipesCount,
      mealPlans: mealSlotsCount,
      pantryItems: pantryCount,
      caloriesToday: todayCalories,
      expiringPantryItems: expiringItems.length,
      expiringItems: expiringItems.map((i) => i.name),
    },
  });
}));

module.exports = router;