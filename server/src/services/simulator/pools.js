import { Account, Device } from '../../models/index.js';

/** Load the account universe once per run so the generator never queries per transaction. */
export async function loadPools() {
  const [accounts, devices] = await Promise.all([
    Account.find().select('upiId city accountType isMule').lean(),
    Device.find().select('upiId deviceId -_id').lean(),
  ]);
  const devicesByUpi = new Map();
  for (const d of devices) {
    if (!devicesByUpi.has(d.upiId)) devicesByUpi.set(d.upiId, []);
    devicesByUpi.get(d.upiId).push(d.deviceId);
  }
  return {
    all: accounts,
    personal: accounts.filter((a) => a.accountType === 'personal' && !a.isMule),
    mules: accounts.filter((a) => a.isMule),
    merchants: accounts.filter((a) => a.accountType === 'merchant'),
    devicesByUpi,
    contacts: new Map(), // payer -> { people, merchants }, filled lazily and then stable
  };
}

export const MIN_ACCOUNTS = 20;
