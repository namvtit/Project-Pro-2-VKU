const router = require('express').Router();
const Joi = require('joi');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { PrismaClient } = require('@prisma/client');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const { env } = require('../config/env');

const prisma = new PrismaClient();
const publicUser = ({ id, name, email, calorieGoal, proteinGoal, carbsGoal, fatGoal }) =>
  ({ id, name, email, calorieGoal, proteinGoal, carbsGoal, fatGoal });

router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }),
  validate(Joi.object({
    email: Joi.string().email().lowercase().max(254).required(),
    password: Joi.string().max(128).required(),
  })), asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (!user || !await bcrypt.compare(req.body.password, user.passwordHash)) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }
    const token = jwt.sign({ userId: user.id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN });
    res.json({ success: true, data: { token, user: publicUser(user) } });
  }));

router.get('/me', authenticate, (req, res) => res.json({ success: true, data: publicUser(req.user) }));
module.exports = router;
