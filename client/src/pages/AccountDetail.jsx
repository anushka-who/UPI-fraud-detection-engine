import { Link, useParams } from 'react-router-dom';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAccount } from '../api/hooks.js';
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  QueryState,
  ScoreBar,
  Stat,
  Td,
  Th,
  rowClass,
  tableClass,
  theadClass,
} from '../components/ui.jsx';
import MiniProfile from '../components/MiniProfile.jsx';
import { formatDateTime, formatInr, formatInt, formatTime, timeAgo } from '../utils/format.js';

export default function AccountDetail() {
  const { upiId } = useParams();
  const query = useAccount(upiId);

  return (
    <>
      <PageHeader title="Account" subtitle={upiId} />
      <QueryState query={query}>
        {({ account, recentTxns, alerts, devices, risk }) => (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Card className="sm:col-span-2 lg:col-span-1">
                <MiniProfile role="Profile" account={account} />
              </Card>
              <Stat label="Transactions" value={formatInt(risk.totalTxns)} />
              <Stat label="Flagged" value={formatInt(risk.flagged)} tone="amber" />
              <Stat label="Blocked" value={formatInt(risk.blocked)} tone="red" />
              <Stat
                label="Peak risk"
                value={risk.maxRiskScore}
                hint={`${risk.openAlerts} open alerts`}
              />
            </div>

            <Card title="Risk timeline (latest 40 transactions)">
              {risk.timeline.length < 2 ? (
                <EmptyState title="Not enough activity to chart yet" />
              ) : (
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={risk.timeline.map((t) => ({ ...t, time: formatTime(t.timestamp) }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                      <XAxis
                        dataKey="time"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        minTickGap={30}
                      />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} />
                      <Tooltip />
                      <ReferenceLine y={40} stroke="#f59e0b" strokeDasharray="4 4" />
                      <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="4 4" />
                      <Line
                        type="monotone"
                        dataKey="riskScore"
                        stroke="#6366f1"
                        dot={false}
                        strokeWidth={2}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <div className="grid gap-4 xl:grid-cols-3">
              <Card title="Devices" className="xl:col-span-1">
                {devices.length === 0 ? (
                  <EmptyState title="No devices recorded" />
                ) : (
                  <ul className="space-y-2 text-sm">
                    {devices.map((d) => (
                      <li key={d.deviceId} className="flex justify-between gap-3">
                        <span className="truncate font-mono text-xs">{d.deviceId}</span>
                        <span className="whitespace-nowrap text-xs text-slate-500">
                          seen {timeAgo(d.lastSeenAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card title="Alert history" className="xl:col-span-2">
                {alerts.length === 0 ? (
                  <EmptyState title="No alerts for this account" />
                ) : (
                  <div className="-mx-4 -mt-4 overflow-x-auto">
                    <table className={tableClass}>
                      <thead className={theadClass}>
                        <tr>
                          <Th>When</Th>
                          <Th>Score</Th>
                          <Th>Role</Th>
                          <Th>Status</Th>
                          <Th />
                        </tr>
                      </thead>
                      <tbody>
                        {alerts.map((a) => (
                          <tr key={a._id} className={rowClass}>
                            <Td className="whitespace-nowrap">{formatDateTime(a.createdAt)}</Td>
                            <Td>
                              <ScoreBar score={a.riskScore} />
                            </Td>
                            <Td>{a.payerUpi === upiId ? 'Payer' : 'Payee'}</Td>
                            <Td>
                              <Badge value={a.status} />
                            </Td>
                            <Td className="text-right">
                              <Link
                                to={`/alerts/${a._id}`}
                                className="text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                Review
                              </Link>
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>

            <Card title="Recent transactions">
              <div className="-mx-4 -mt-4 overflow-x-auto">
                <table className={tableClass}>
                  <thead className={theadClass}>
                    <tr>
                      <Th>When</Th>
                      <Th>Direction</Th>
                      <Th>Counterparty</Th>
                      <Th className="text-right">Amount</Th>
                      <Th>Score</Th>
                      <Th>Decision</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTxns.map((t) => {
                      const out = t.payerUpi === upiId;
                      return (
                        <tr key={t.txnId} className={rowClass}>
                          <Td className="whitespace-nowrap">
                            <Link
                              to={`/transactions/${t.txnId}`}
                              className="text-indigo-600 hover:underline dark:text-indigo-400"
                            >
                              {formatDateTime(t.timestamp)}
                            </Link>
                          </Td>
                          <Td>{out ? 'Sent' : 'Received'}</Td>
                          <Td className="max-w-[14rem] truncate">
                            {out ? t.payeeUpi : t.payerUpi}
                          </Td>
                          <Td className="text-right tabular-nums">{formatInr(t.amount)}</Td>
                          <Td>
                            <ScoreBar score={t.riskScore} />
                          </Td>
                          <Td>
                            <Badge value={t.status} />
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </QueryState>
    </>
  );
}
