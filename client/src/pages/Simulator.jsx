import { useEffect, useState } from 'react';
import { useSimulatorAction, useSimulatorStatus } from '../api/hooks.js';
import { errorMessage } from '../api/client.js';
import { Badge, Button, Card, PageHeader, QueryState, Stat } from '../components/ui.jsx';
import { formatInt, humanize } from '../utils/format.js';

const SCENARIO_INFO = {
  account_takeover: 'New device, large transfer to a new payee, in the small hours.',
  mule_fan_in: 'Many victims pay one mule account, which then cashes out fast.',
  smurfing: 'Repeated payments just under the ₹50,000 limit.',
  rapid_burst: 'One account fires many payments within seconds.',
  collect_scam: 'A run of fake collect requests aimed at one victim.',
  impossible_travel: 'Same account used in two distant cities within minutes.',
};

function Controls({ status }) {
  const action = useSimulatorAction();
  const [fraudPct, setFraudPct] = useState(Math.round(status.config.fraudRate * 100));
  const [tps, setTps] = useState(status.config.txnsPerSecond);
  const [message, setMessage] = useState(null);

  // Follow the server if another admin changes the config.
  useEffect(() => {
    setFraudPct(Math.round(status.config.fraudRate * 100));
    setTps(status.config.txnsPerSecond);
  }, [status.config.fraudRate, status.config.txnsPerSecond]);

  const call = (method, path, body, onOk) =>
    action.mutate({ method, path, body }, { onSuccess: onOk });

  const dirty =
    fraudPct !== Math.round(status.config.fraudRate * 100) || tps !== status.config.txnsPerSecond;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Traffic">
        <div className="mb-4 flex items-center gap-3">
          <Badge
            value={status.running ? 'approved' : 'normal'}
            label={status.running ? 'Running' : 'Stopped'}
          />
          {status.running ? (
            <Button
              variant="danger"
              disabled={action.isPending}
              onClick={() => call('post', '/simulator/stop')}
            >
              Stop
            </Button>
          ) : (
            <Button disabled={action.isPending} onClick={() => call('post', '/simulator/start')}>
              Start
            </Button>
          )}
        </div>

        <label className="block text-sm">
          <span className="flex justify-between text-slate-500">
            <span>Fraud rate</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">{fraudPct}%</span>
          </span>
          <input
            className="mt-1 w-full"
            type="range"
            min={0}
            max={20}
            step={1}
            value={fraudPct}
            onChange={(e) => setFraudPct(Number(e.target.value))}
            aria-label="Fraud rate"
          />
        </label>
        <label className="mt-3 block text-sm">
          <span className="flex justify-between text-slate-500">
            <span>Speed (transactions per second)</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">{tps}</span>
          </span>
          <input
            className="mt-1 w-full"
            type="range"
            min={0.5}
            max={10}
            step={0.5}
            value={tps}
            onChange={(e) => setTps(Number(e.target.value))}
            aria-label="Transactions per second"
          />
        </label>
        <Button
          className="mt-3"
          disabled={!dirty || action.isPending}
          onClick={() =>
            call('put', '/simulator/config', { fraudRate: fraudPct / 100, txnsPerSecond: tps })
          }
        >
          Apply
        </Button>
      </Card>

      <Card title="Inject a scenario now">
        <p className="mb-3 text-xs text-slate-500">
          Works even when the simulator is stopped. Handy for demos.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {status.scenarios.map((s) => (
            <button
              key={s}
              disabled={action.isPending}
              onClick={() =>
                call('post', '/simulator/inject', { scenario: s }, (d) =>
                  setMessage(`Queued ${d.queued} ${humanize(d.scenario)} transactions`),
                )
              }
              className="rounded-md border border-slate-200 p-2.5 text-left text-sm hover:border-indigo-400 hover:bg-indigo-50 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-indigo-950"
            >
              <span className="block font-medium capitalize">{humanize(s)}</span>
              <span className="block text-xs text-slate-500">{SCENARIO_INFO[s]}</span>
            </button>
          ))}
        </div>
        {message && <p className="mt-3 text-sm text-emerald-600">{message}</p>}
      </Card>

      {action.isError && (
        <p role="alert" className="text-sm text-red-600 lg:col-span-2">
          {errorMessage(action.error)}
        </p>
      )}
    </div>
  );
}

export default function Simulator() {
  const query = useSimulatorStatus();
  return (
    <>
      <PageHeader
        title="Simulator"
        subtitle="Synthetic traffic with ground-truth fraud labels, scored by the same engine as the API"
      />
      <QueryState query={query}>
        {(s) => (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Emitted this run" value={formatInt(s.stats.emitted)} />
              <Stat label="Fraud emitted" value={formatInt(s.stats.fraudEmitted)} tone="red" />
              <Stat
                label="Fraud share"
                value={
                  s.stats.emitted
                    ? `${((s.stats.fraudEmitted / s.stats.emitted) * 100).toFixed(1)}%`
                    : '-'
                }
              />
              <Stat
                label="Errors"
                value={formatInt(s.stats.errors)}
                tone={s.stats.errors ? 'red' : undefined}
                hint={s.stats.lastError ?? undefined}
              />
            </div>
            <Controls status={s} />
            {Object.keys(s.stats.byScenario).length > 0 && (
              <Card title="Fraud txns emitted by scenario">
                <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(s.stats.byScenario).map(([k, v]) => (
                    <li key={k} className="flex justify-between">
                      <span className="capitalize">{humanize(k)}</span>
                      <span className="tabular-nums">{v}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
      </QueryState>
    </>
  );
}
