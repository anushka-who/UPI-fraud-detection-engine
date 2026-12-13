import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTransactions } from '../api/hooks.js';
import { useEventStream } from '../api/useEventStream.js';
import TxnDrawer from '../components/TxnDrawer.jsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ScoreBar,
  Spinner,
  Td,
  Th,
  rowClass,
  tableClass,
  theadClass,
} from '../components/ui.jsx';
import { formatInr, formatTime, humanize } from '../utils/format.js';

const MAX_ROWS = 200;
const ROW_TINT = {
  flagged: 'bg-amber-50/70 dark:bg-amber-950/30',
  blocked: 'bg-red-50/80 dark:bg-red-950/30',
  approved: '',
};
const FILTERS = ['all', 'flagged', 'blocked'];

export default function LiveFeed() {
  const qc = useQueryClient();
  const initial = useTransactions({ limit: 50, page: 1 }, { refetchOnWindowFocus: false });
  const [rows, setRows] = useState([]);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const pausedRef = useRef(false);
  const seeded = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Seed the table once with recent history, then let the stream take over.
  useEffect(() => {
    if (!seeded.current && initial.data) {
      seeded.current = true;
      setRows((prev) => {
        const seen = new Set(prev.map((r) => r.txnId));
        return [...prev, ...initial.data.items.filter((t) => !seen.has(t.txnId))].slice(
          0,
          MAX_ROWS,
        );
      });
    }
  }, [initial.data]);

  const onEvent = useCallback(
    (ev) => {
      if (ev.name === 'transaction' && !pausedRef.current) {
        setRows((prev) => [ev.data, ...prev].slice(0, MAX_ROWS));
      }
      if (ev.name === 'alert') qc.invalidateQueries({ queryKey: ['alerts'] });
    },
    [qc],
  );
  const connected = useEventStream(onEvent);

  const visible = filter === 'all' ? rows : rows.filter((r) => r.status === filter);

  return (
    <>
      <PageHeader
        title="Live feed"
        subtitle="Transactions appear here the moment they are scored"
        actions={
          <>
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span
                className={`h-2 w-2 rounded-full ${connected ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'}`}
              />
              {connected ? 'Connected' : 'Reconnecting...'}
            </span>
            <Button variant="ghost" onClick={() => setPaused((p) => !p)}>
              {paused ? 'Resume' : 'Pause'}
            </Button>
          </>
        }
      />
      <div className="mb-3 flex gap-1.5">
        {FILTERS.map((f) => (
          <Button
            key={f}
            variant={filter === f ? 'primary' : 'ghost'}
            className="px-2.5 py-1 text-xs capitalize"
            onClick={() => setFilter(f)}
          >
            {f}
          </Button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {initial.isLoading ? (
          <Spinner />
        ) : visible.length === 0 ? (
          <EmptyState
            title="Waiting for transactions"
            hint="Start the simulator (admin) or POST to /api/transactions."
          />
        ) : (
          <div className="-m-4 max-h-[70vh] overflow-auto">
            <table className={tableClass}>
              <thead className={`${theadClass} sticky top-0 bg-white dark:bg-slate-900`}>
                <tr>
                  <Th>Time (IST)</Th>
                  <Th>From</Th>
                  <Th>To</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Channel</Th>
                  <Th>Score</Th>
                  <Th>Decision</Th>
                  <Th>Top rule</Th>
                </tr>
              </thead>
              <tbody>
                {visible.map((t) => (
                  <tr
                    key={t.txnId}
                    className={`${rowClass} cursor-pointer ${ROW_TINT[t.status]}`}
                    onClick={() => setSelected(t.txnId)}
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setSelected(t.txnId)}
                  >
                    <Td className="whitespace-nowrap tabular-nums">{formatTime(t.timestamp)}</Td>
                    <Td className="max-w-[11rem] truncate">{t.payerUpi}</Td>
                    <Td className="max-w-[11rem] truncate">{t.payeeUpi}</Td>
                    <Td className="text-right tabular-nums">{formatInr(t.amount)}</Td>
                    <Td>{t.channel}</Td>
                    <Td>
                      <ScoreBar score={t.riskScore} />
                    </Td>
                    <Td>
                      <Badge value={t.status} />
                    </Td>
                    <Td className="max-w-[10rem] truncate text-xs capitalize text-slate-500">
                      {humanize(t.triggeredRules?.[0]?.key) || '-'}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {selected && <TxnDrawer txnId={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
