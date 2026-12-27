import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import { Staff } from '../models/staff.js';
import { requireAuth } from './middleware.js';
import { signToken } from './token.js';

const loginSchema = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string().min(1).max(200),
});

// Compared against when the email is unknown, so that both failures take the
// same time and do not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('no-such-account', 10);

// Slows down password guessing: 10 failures per address in 15 minutes.
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many failed attempts, try again later' },
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const staff = await Staff.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, staff?.passwordHash ?? DUMMY_HASH);
  if (!staff || !matches) throw new HttpError(401, 'Wrong email or password');

  const current = { id: staff.id, name: staff.name, role: staff.role };
  res.json({ token: signToken(current), staff: current });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json(req.staff);
});
