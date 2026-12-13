import { velocityPayer } from './velocityPayer.js';
import { highAmount } from './highAmount.js';
import { newDeviceHighAmount } from './newDeviceHighAmount.js';
import { newPayeeHighAmount } from './newPayeeHighAmount.js';
import { oddHours } from './oddHours.js';
import { fanOut } from './fanOut.js';
import { fanInMule } from './fanInMule.js';
import { structuring } from './structuring.js';
import { geoImpossible } from './geoImpossible.js';
import { collectAbuse } from './collectAbuse.js';
import { newAccountActivity } from './newAccountActivity.js';

/** Order only affects display order of fired rules, never the score. */
export const ALL_RULES = [
  velocityPayer,
  highAmount,
  newDeviceHighAmount,
  newPayeeHighAmount,
  oddHours,
  fanOut,
  fanInMule,
  structuring,
  geoImpossible,
  collectAbuse,
  newAccountActivity,
];

export const RULES_BY_KEY = Object.fromEntries(ALL_RULES.map((r) => [r.key, r]));
