import { Link, useParams } from 'react-router-dom';
import { useTransaction } from '../api/hooks.js';
import TxnDetail from '../components/TxnDetail.jsx';
import { PageHeader, QueryState } from '../components/ui.jsx';

export default function TransactionPage() {
  const { txnId } = useParams();
  const query = useTransaction(txnId);
  return (
    <>
      <PageHeader
        title="Transaction detail"
        actions={
          <Link to="/live" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
            ← Live feed
          </Link>
        }
      />
      <QueryState query={query}>
        {(d) => (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <TxnDetail transaction={d.transaction} payer={d.payer} payee={d.payee} />
            </div>
            {d.alert && (
              <Link
                to={`/alerts/${d.alert._id}`}
                className="h-fit rounded-lg border border-slate-200 bg-white p-4 text-sm shadow-sm hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
              >
                This transaction raised an alert ({d.alert.status}). <b>Open alert →</b>
              </Link>
            )}
          </div>
        )}
      </QueryState>
    </>
  );
}
