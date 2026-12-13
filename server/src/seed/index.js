import { env } from '../config/env.js';
import { connectDb, disconnectDb } from '../config/db.js';
import { Account, Device, Rule, User } from '../models/index.js';
import { seedAll } from './seed.js';

async function main() {
  await connectDb(env.MONGODB_URI);
  const inserted = await seedAll(env);
  const totals = {
    users: await User.countDocuments(),
    rules: await Rule.countDocuments(),
    accounts: await Account.countDocuments(),
    devices: await Device.countDocuments(),
  };
  console.log('Newly inserted this run:', inserted);
  console.log('Totals in database:     ', totals);
}

main()
  .catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
