const { sendSuccess } = require('../utils/apiResponse');

/**
 * Route aggregator for /api/v1/*.
 * All feature routes are mounted here.
 *
 * Mounted routes:
 *   /ai/*       — AI features (food recognition, receipt scan, meal suggestions)
 *   /recipes/*  — Recipe CRUD + AI generation
 *   /pantry/*   — Pantry item CRUD + scanning
 *   /meal-plan/* — Multi-dish meal planner
 *   /calories/* — Calorie tracker + food photo analysis
 *   /dashboard/* — Aggregated stats
 */
const router = require('express').Router();

// Health check within v1
router.get('/', (req, res) => {
  sendSuccess(res, { message: 'ChefOne API v1' });
});

const { resolveAccount, authenticate } = require('../middleware/auth');
router.use('/auth', require('./auth.routes'));

// Feature routes
router.use('/ai', require('./ai.routes'));
router.use('/recipes', require('./recipes.routes'));
router.use('/pantry', resolveAccount, require('./pantry.routes'));
router.use('/meal-plan', resolveAccount, require('./mealPlan.routes'));
router.use('/calories', authenticate, require('./calories.routes'));
router.use('/dashboard', resolveAccount, require('./dashboard.routes'));
router.use('/export', authenticate, require('./export.routes'));

module.exports = router;