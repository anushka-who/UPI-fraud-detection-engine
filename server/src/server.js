import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';

async function main() {
  const app = createApp();
  app.listen(env.PORT, () => console.log(`API listening on http://localhost:${env.PORT}`));
  // Start serving first so /api/health can report db:"down" instead of the process crashing.
  try {
    await connectDb(env.MONGODB_URI);
    console.log('MongoDB connected');
  } catch (err) {
    console.error(`MongoDB connection failed: ${err.message}`);
    process.exitCode = 1;
  }
}

main();
