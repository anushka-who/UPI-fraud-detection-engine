import { useEvaluation } from '../api/hooks.js';
import {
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
import { formatInt, formatRatio, humanize } from '../utils/format.js';

function Matrix({ m }) {
  const cell = (label, value, tone) => (
    <div className={`rounded-md border p-4 text-center ${tone}`}>
      <p className="text-2xl font-semibold tabular-nums">{formatInt(value)}</p>
      <p className="text-xs text-slate-600 dark:text-slate-300">{label}</p>
    </div>
  );
  const good = 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40';
  const bad = 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40';
  return (
    <div className="grid grid-cols-[auto_1fr_1fr] items-stretch gap-2 text-sm">
      <div />
      <p className="text-center text-xs font-semibold uppercase text-slate-500">Predicted fraud</p>
      <p className="text-center text-xs font-semibold uppercase text-slate-500">Predicted normal</p>
      <p className="flex items-center text-xs font-semibold uppercase text-slate-500 [writing-mode:vertical-rl] rotate-180">
        Actually fraud
      </p>
      {cell('True positives (caught)', m.tp, good)}
      {cell('False negatives (missed)', m.fn, bad)}
      <p className="flex items-center text-xs font-semibold uppercase text-slate-500 [writing-mode:vertical-rl] rotate-180">
        Actually normal
      </p>
      {cell('False positives (false alarms)', m.fp, bad)}
      {cell('True negatives (correct)', m.tn, good)}
    </div>
  );
}

export default function Evaluation() {
  const query = useEvaluation();
  return (
    <>
      <PageHeader
        title="Evaluation"
        subtitle="How the rule engine performs against the simulator's ground-truth labels"
      />
      <QueryState
        query={query}
        empty={Object.assign((d) => d.totalEvaluated === 0, {
          element: (
            <EmptyState
              title="Nothing to evaluate yet"
              hint="Run the simulator for a while, then come back."
            />
          ),
        })}
      >
        {(e) => (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Stat
                label="Precision"
                value={formatRatio(e.precision)}
                hint="Of alerts raised, how many were real fraud"
              />
              <Stat
                label="Recall"
                value={formatRatio(e.recall)}
                hint="Of real fraud, how much was caught"
              />
              <Stat
                label="False-positive rate"
                value={formatRatio(e.falsePositiveRate, 2)}
                hint="Normal txns wrongly stopped"
                tone={e.falsePositiveRate > 0.02 ? 'amber' : undefined}
              />
              <Stat label="F1" value={formatRatio(e.f1)} />
              <Stat label="Evaluated" value={formatInt(e.totalEvaluated)} hint="transactions" />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Confusion matrix">
                <Matrix m={e.confusionMatrix} />
                <p className="mt-3 text-xs text-slate-500">
                  "Predicted fraud" means the engine flagged or blocked the transaction.
                </p>
              </Card>

              <Card title="Detection rate by scenario">
                {e.perScenario.length === 0 ? (
                  <EmptyState title="No labelled fraud yet" />
                ) : (
                  <table className={tableClass}>
                    <thead className={theadClass}>
                      <tr>
                        <Th>Scenario</Th>
                        <Th className="text-right">Txns</Th>
                        <Th className="text-right">Caught</Th>
                        <Th>Detection</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {e.perScenario.map((s) => (
                        <tr key={s.scenario} className={rowClass}>
                          <Td className="capitalize">{humanize(s.scenario)}</Td>
                          <Td className="text-right tabular-nums">{s.total}</Td>
                          <Td className="text-right tabular-nums">{s.detected}</Td>
                          <Td>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                <div
                                  className="h-full bg-indigo-500"
                                  style={{ width: `${(s.detectionRate ?? 0) * 100}%` }}
                                />
                              </div>
                              <span className="text-xs tabular-nums">
                                {formatRatio(s.detectionRate, 0)}
                              </span>
                            </div>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>
            </div>

            <Card title="How to read this">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                The labels come from the same simulator that generates the fraud, so these numbers
                show how well the rules recognise <em>these six synthetic patterns</em>, not how
                they would do on real UPI traffic. Treat them as a regression benchmark: if a rule
                or weight change moves precision or recall, you will see it here.
              </p>
            </Card>
          </div>
        )}
      </QueryState>
    </>
  );
}
