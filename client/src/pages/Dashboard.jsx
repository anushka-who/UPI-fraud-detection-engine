import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useEvaluation, useOverview, useTimeseries, useTopRisky } from '../api/hooks.js';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  QueryState,
  Stat,
  Td,
  Th,
  rowClass,
  tableClass,
  theadClass,
} from '../components/ui.jsx';
import { formatInr, formatInt, formatPct, humanize } from '../utils/format.js';

const COLORS = { approved: '#10b981', flagged: '#f59e0b', blocked: '#ef4444' };
const AXIS = { fontSize: 11, fill: '#64748b' };

function bucketLabel(iso, interval) {
  const d = new Date(iso);
  return interval === 'hour'
    ? d.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      })
    : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', timeZone: 'Asia/Kolkata' });
}

function Kpis() {
  const q = useOverview();
  return (
    <QueryState query={q}>
      {(o) => (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Total transactions" value={formatInt(o.totalTxns)} />
          <Stat
            label="Flagged"
            value={formatPct(o.flaggedPct)}
            tone="amber"
            hint={`${formatInt(o.flagged)} txns`}
          />
          <Stat
            label="Blocked"
            value={formatPct(o.blockedPct)}
            tone="red"
            hint={`${formatInt(o.blocked)} txns`}
          />
          <Stat label="Open alerts" value={formatInt(o.openAlerts)} />
          <Stat label="₹ blocked" value={formatInr(o.amountBlocked)} tone="red" />
        </div>
      )}
    </QueryState>
  );
}

function TxnsOverTime() {
  const [interval, setInterval] = useState('hour');
  const q = useTimeseries(interval);
  return (
    <Card
      title="Transactions over time"
      action={
        <div className="flex gap-1">
          {['hour', 'day'].map((i) => (
            <Button
              key={i}
              variant={interval === i ? 'primary' : 'ghost'}
              className="px-2 py-0.5 text-xs"
              onClick={() => setInterval(i)}
            >
              {i === 'hour' ? 'Last 24h' : 'Last 30d'}
            </Button>
          ))}
        </div>
      }
    >
      <QueryState
        query={q}
        empty={Object.assign((d) => d.items.length === 0, {
          element: (
            <EmptyState
              title="No transactions yet"
              hint="Start the simulator to generate traffic."
            />
          ),
        })}
      >
        {(d) => (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={d.items.map((i) => ({ ...i, label: bucketLabel(i.bucket, interval) }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={AXIS} />
                <YAxis tick={AXIS} allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="approved" stackId="a" fill={COLORS.approved} />
                <Bar dataKey="flagged" stackId="a" fill={COLORS.flagged} />
                <Bar dataKey="blocked" stackId="a" fill={COLORS.blocked} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </QueryState>
    </Card>
  );
}

function FraudByScenario() {
  const q = useEvaluation();
  return (
    <Card title="Fraud by scenario (simulator labels)">
      <QueryState
        query={q}
        empty={Object.assign((d) => d.perScenario.length === 0, {
          element: (
            <EmptyState
              title="No labelled fraud yet"
              hint="Inject a scenario on the Simulator page."
            />
          ),
        })}
      >
        {(d) => (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={d.perScenario.map((s) => ({
                  ...s,
                  name: humanize(s.scenario),
                  missed: s.total - s.detected,
                }))}
                margin={{ left: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={AXIS} allowDecimals={false} />
                <YAxis type="category" dataKey="name" tick={AXIS} width={110} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="detected" stackId="a" fill="#6366f1" name="Caught" />
                <Bar dataKey="missed" stackId="a" fill="#cbd5e1" name="Missed" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </QueryState>
    </Card>
  );
}

function TopRisky() {
  const q = useTopRisky();
  return (
    <Card title="Top risky accounts">
      <QueryState
        query={q}
        empty={Object.assign((d) => d.items.length === 0, {
          element: <EmptyState title="Nothing risky yet" />,
        })}
      >
        {(d) => (
          <div className="overflow-x-auto">
            <table className={tableClass}>
              <thead className={theadClass}>
                <tr>
                  <Th>Account</Th>
                  <Th>City</Th>
                  <Th>Tag</Th>
                  <Th className="text-right">Flagged/blocked</Th>
                  <Th className="text-right">Blocked</Th>
                  <Th className="text-right">Max score</Th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((a) => (
                  <tr key={a.upiId} className={rowClass}>
                    <Td>
                      <Link
                        className="text-indigo-600 hover:underline dark:text-indigo-400"
                        to={`/accounts/${encodeURIComponent(a.upiId)}`}
                      >
                        {a.upiId}
                      </Link>
                      <div className="text-xs text-slate-500">{a.holderName}</div>
                    </Td>
                    <Td>{a.city}</Td>
                    <Td>
                      <Badge value={a.riskTag} />
                    </Td>
                    <Td className="text-right tabular-nums">{a.flaggedOrBlocked}</Td>
                    <Td className="text-right tabular-nums">{a.blocked}</Td>
                    <Td className="text-right tabular-nums">{a.maxScore}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </QueryState>
    </Card>
  );
}

export default function Dashboard() {
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Live overview of scored transactions and alerts" />
      <Kpis />
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <TxnsOverTime />
        <FraudByScenario />
      </div>
      <div className="mt-4">
        <TopRisky />
      </div>
    </>
  );
}
