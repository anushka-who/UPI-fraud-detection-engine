import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAlerts, usePatchAlert } from '../api/hooks.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Pagination,
  QueryState,
  ScoreBar,
  Td,
  Th,
  rowClass,
  tableClass,
  theadClass,
} from '../components/ui.jsx';
import { formatInr, timeAgo } from '../utils/format.js';

const TABS = [
  { value: undefined, label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'confirmed_fraud', label: 'Confirmed fraud' },
  { value: 'false_positive', label: 'False positive' },
];

export default function Alerts() {
  const [status, setStatus] = useState('open');
  const [sort, setSort] = useState('score');
  const [page, setPage] = useState(1);
  const params = { status, sort, page, limit: 20 };
  const query = useAlerts(params);
  const patch = usePatchAlert();

  const setFilter = (v) => {
    setStatus(v);
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Alert queue" subtitle="Review flagged and blocked transactions" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <Button
              key={t.label}
              variant={status === t.value ? 'primary' : 'ghost'}
              className="px-2.5 py-1 text-xs"
              onClick={() => setFilter(t.value)}
            >
              {t.label}
            </Button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-500">
          Sort
          <select
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="score">Highest risk</option>
            <option value="newest">Newest</option>
          </select>
        </label>
      </div>

      <Card>
        <QueryState
          query={query}
          empty={Object.assign((d) => d.items.length === 0, {
            element: (
              <EmptyState title="No alerts here" hint="Nothing matches this filter right now." />
            ),
          })}
        >
          {(d) => (
            <>
              <div className="-mx-4 -mt-4 overflow-x-auto">
                <table className={tableClass}>
                  <thead className={theadClass}>
                    <tr>
                      <Th>Score</Th>
                      <Th>Decision</Th>
                      <Th>Payer → payee</Th>
                      <Th className="text-right">Amount</Th>
                      <Th>Top reasons</Th>
                      <Th>Status</Th>
                      <Th>Assigned</Th>
                      <Th>Age</Th>
                      <Th />
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((a) => (
                      <tr key={a._id} className={rowClass}>
                        <Td>
                          <ScoreBar score={a.riskScore} />
                        </Td>
                        <Td>
                          <Badge value={a.txnStatus} />
                        </Td>
                        <Td className="max-w-[16rem]">
                          <div className="truncate">{a.payerUpi}</div>
                          <div className="truncate text-xs text-slate-500">→ {a.payeeUpi}</div>
                        </Td>
                        <Td className="text-right tabular-nums">{formatInr(a.amount)}</Td>
                        <Td className="max-w-[14rem] truncate text-xs capitalize text-slate-500">
                          {a.reasons.map((r) => r.key.replace(/_/g, ' ')).join(', ')}
                        </Td>
                        <Td>
                          <Badge value={a.status} />
                        </Td>
                        <Td className="text-xs">{a.assignedTo?.name ?? '-'}</Td>
                        <Td className="whitespace-nowrap text-xs text-slate-500">
                          {timeAgo(a.createdAt)}
                        </Td>
                        <Td className="whitespace-nowrap text-right">
                          {!a.assignedTo && a.status === 'open' && (
                            <Button
                              variant="ghost"
                              className="mr-1.5 px-2 py-0.5 text-xs"
                              disabled={patch.isPending}
                              onClick={() => patch.mutate({ id: a._id, assignedTo: 'me' })}
                            >
                              Assign to me
                            </Button>
                          )}
                          <Link
                            to={`/alerts/${a._id}`}
                            className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            Review
                          </Link>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={d.page} limit={d.limit} total={d.total} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  );
}
