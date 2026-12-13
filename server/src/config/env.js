import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/upi_fraud'),
  MONGODB_URI_TEST: z.string().min(1).default('mongodb://127.0.0.1:27017/upi_fraud_test'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ADMIN_PASSWORD: z.string().optional(),
  ANALYST_PASSWORD: z.string().optional(),
});

function load() {
  // Tests run without a .env: give them a throwaway secret so the suite is self-contained.
  const raw = { ...process.env };
  if (raw.NODE_ENV === 'test' && !raw.JWT_SECRET) raw.JWT_SECRET = 'test-secret-'.padEnd(40, 'x');
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${msg}. Copy server/.env.example to server/.env.`);
  }
  return Object.freeze(parsed.data);
}

export const env = load();
