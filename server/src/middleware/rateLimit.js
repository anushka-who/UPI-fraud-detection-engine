import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

// 10 attempts per 15 minutes per IP slows password guessing. Relaxed under test so the suite
// can log in many times.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: { code: 'RATE_LIMITED', message: 'Too many login attempts, try again in 15 minutes' },
  },
});
