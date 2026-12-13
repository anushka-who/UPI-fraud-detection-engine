import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTransaction } from '../api/hooks.js';
import TxnDetail from './TxnDetail.jsx';
import { Button, QueryState } from './ui.jsx';

/** Slide-over panel opened from the live feed. Esc or the backdrop closes it. */
export default function TxnDrawer({ txnId, onClose }) {
  const query = useTransaction(txnId);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-label="Transaction detail"
    >
      <button className="absolute inset-0 bg-slate-900/40" aria-label="Close" onClick={onClose} />
      <aside className="relative z-10 h-full w-full max-w-md overflow-y-auto bg-slate-50 p-4 shadow-xl dark:bg-slate-950">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Transaction detail</h2>
          <div className="flex items-center gap-2">
            <Link
              to={`/transactions/${txnId}`}
              className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Open page
            </Link>
            <Button variant="ghost" className="px-2 py-1" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
        <QueryState query={query}>
          {(d) => <TxnDetail transaction={d.transaction} payer={d.payer} payee={d.payee} />}
        </QueryState>
      </aside>
    </div>
  );
}
