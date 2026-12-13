import { Link } from 'react-router-dom';
import RuleBreakdown from './RuleBreakdown.jsx';
import MiniProfile from './MiniProfile.jsx';
import { Badge, Card } from './ui.jsx';
import { formatDateTime, formatInr, humanize } from '../utils/format.js';

const Row = ({ k, children }) => (
  <div className="flex justify-between gap-4 py-1 text-sm">
    <dt className="text-slate-500">{k}</dt>
    <dd className="text-right font-medium">{children}</dd>
  </div>
);

/** Used by the live-feed drawer, the transaction page and the alert page. */
export default function TxnDetail({ transaction: t, payer, payee, compact = false }) {
  if (!t) return null;
  return (
    <div className="space-y-4">
      <Card title="Transaction">
        <dl>
          <Row k="Amount">{formatInr(t.amount)}</Row>
          <Row k="Decision">
            <Badge value={t.status} />
          </Row>
          <Row k="When (IST)">{formatDateTime(t.timestamp)}</Row>
          <Row k="Channel">{t.channel}</Row>
          <Row k="From">
            <Link
              className="text-indigo-600 hover:underline dark:text-indigo-400"
              to={`/accounts/${encodeURIComponent(t.payerUpi)}`}
            >
              {t.payerUpi}
            </Link>
          </Row>
          <Row k="To">
            <Link
              className="text-indigo-600 hover:underline dark:text-indigo-400"
              to={`/accounts/${encodeURIComponent(t.payeeUpi)}`}
            >
              {t.payeeUpi}
            </Link>
          </Row>
          <Row k="Device">{t.deviceId}</Row>
          <Row k="City / IP">
            {t.city ?? '-'} · {t.ip ?? '-'}
          </Row>
          {t.isFraudGroundTruth && (
            <Row k="Simulator label">
              <Badge value="confirmed_fraud" label={`fraud: ${humanize(t.fraudScenario)}`} />
            </Row>
          )}
          <Row k="Txn ID">
            <span className="font-mono text-xs">{t.txnId}</span>
          </Row>
        </dl>
      </Card>

      <Card title={`Why it scored ${t.riskScore}`}>
        <RuleBreakdown rules={t.triggeredRules} score={t.riskScore} />
      </Card>

      {!compact && (
        <Card title="Parties">
          <div className="grid gap-5 sm:grid-cols-2">
            <MiniProfile role="Payer" account={payer} />
            <MiniProfile role="Payee" account={payee} />
          </div>
        </Card>
      )}
    </div>
  );
}
