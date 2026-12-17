const { PrismaClient } = require('@prisma/client');
const { buildNutritionFhirBundle } = require('../services/fhir.service');

const prisma = new PrismaClient();

async function exportNutritionFhir(req, res) {
  const days = Number(req.query.days);
  const generatedAt = new Date();
  const end = new Date(generatedAt);
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));

  const calorieEntries = await prisma.calorieEntry.findMany({
    where: { userId: req.userId, date: { gte: start, lte: end } },
    select: {
      id: true, date: true, mealType: true, foodName: true, quantity: true,
      unit: true, calories: true, protein: true, carbs: true, fat: true,
    },
  });

  return res.status(200).set({
    'Content-Type': 'application/fhir+json; charset=utf-8',
    'Content-Disposition': 'attachment; filename="nutrition-fhir-bundle.json"',
    'Cache-Control': 'no-store',
  }).json(buildNutritionFhirBundle({ user: req.user, calorieEntries, rangeDays: days, generatedAt }));
}

module.exports = { exportNutritionFhir };
