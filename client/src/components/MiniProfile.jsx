import { Link } from 'react-router-dom';
import { Badge } from './ui.jsx';
import { formatInr, formatInt } from '../utils/format.js';

export default function MiniProfile({ role, account }) {
  if (!account) return <p className="text-sm text-slate-500">{role}: account not found</p>;
  return (
    <div className="text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{role}</p>
      <Link
        to={`/accounts/${encodeURIComponent(account.upiId)}`}
        className="mt-1 block font-medium text-indigo-600 hover:underline dark:text-indigo-400"
      >
        {account.upiId}
      </Link>
      <p className="text-slate-600 dark:text-slate-300">
        {account.holderName} · {account.city}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <Badge value={account.riskTag} />
        <Badge value="normal" label={`KYC ${account.kycLevel}`} />
        <Badge value="normal" label={account.accountType} />
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        Avg payment {formatInr(account.avgTxnAmount)} over {formatInt(account.txnCount)} txns
      </p>
    </div>
  );
}
