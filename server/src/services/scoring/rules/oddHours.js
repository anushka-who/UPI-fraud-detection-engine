import { istHour, inr } from '../helpers.js';

export const oddHours = {
  key: 'odd_hours',
  name: 'Odd hours',
  description: 'Large payment during the small hours (01:00-04:00 IST), when victims are asleep.',
  // startHour inclusive, endHour exclusive: 1 and 4 means 01:00:00 up to 03:59:59.
  defaults: { weight: 15, params: { startHour: 1, endHour: 4, amountThreshold: 10000 } },

  async evaluate(txn, _ctx, { weight, params }) {
    if (txn.amount <= params.amountThreshold) return null;
    const hour = istHour(txn.timestamp);
    if (hour < params.startHour || hour >= params.endHour) return null;
    return {
      key: this.key,
      weight,
      detail: `${inr(txn.amount)} at ${String(hour).padStart(2, '0')}:xx IST (window ${params.startHour}:00-${params.endHour}:00)`,
    };
  },
};
