import { useState } from 'react';
import { useRules, useSettings, useUpdateRule, useUpdateSettings } from '../api/hooks.js';
import { errorMessage } from '../api/client.js';
import {
  Button,
  Card,
  PageHeader,
  QueryState,
  Td,
  Th,
  rowClass,
  tableClass,
  theadClass,
} from '../components/ui.jsx';
import { humanize } from '../utils/format.js';

const numInput =
  'w-24 rounded-md border border-slate-300 bg-white px-2 py-1 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900';

function RuleRow({ rule }) {
  const update = useUpdateRule();
  const [enabled, setEnabled] = useState(rule.enabled);
  const [weight, setWeight] = useState(String(rule.weight));
  const [params, setParams] = useState(() =>
    Object.fromEntries(Object.entries(rule.params ?? {}).map(([k, v]) => [k, String(v)])),
  );

  const changed =
    enabled !== rule.enabled ||
    Number(weight) !== rule.weight ||
    Object.entries(params).some(([k, v]) => Number(v) !== rule.params[k]);
  const weightOk = Number.isInteger(Number(weight)) && Number(weight) >= 1 && Number(weight) <= 100;
  const paramsOk = Object.values(params).every((v) => v !== '' && Number(v) >= 0);

  const save = () =>
    update.mutate({
      key: rule.key,
      enabled,
      weight: Number(weight),
      params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Number(v)])),
    });

  return (
    <tr className={`${rowClass} align-top`}>
      <Td className="max-w-xs">
        <p className="font-medium">{rule.name}</p>
        <p className="text-xs text-slate-500">{rule.description}</p>
        <p className="mt-0.5 font-mono text-[11px] text-slate-400">{rule.key}</p>
      </Td>
      <Td>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            aria-label={`Enable ${rule.name}`}
          />
          {enabled ? 'On' : 'Off'}
        </label>
      </Td>
      <Td>
        <input
          className={numInput}
          type="number"
          min={1}
          max={100}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          aria-label={`${rule.name} weight`}
        />
      </Td>
      <Td>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {Object.entries(params).map(([k, v]) => (
            <label key={k} className="text-xs text-slate-500">
              <span className="capitalize">
                {humanize(k.replace(/([A-Z])/g, ' $1').toLowerCase())}
              </span>
              <input
                className={`${numInput} mt-0.5 block`}
                type="number"
                min={0}
                step="any"
                value={v}
                onChange={(e) => setParams((p) => ({ ...p, [k]: e.target.value }))}
              />
            </label>
          ))}
        </div>
      </Td>
      <Td className="whitespace-nowrap">
        <Button disabled={!changed || !weightOk || !paramsOk || update.isPending} onClick={save}>
          {update.isPending ? 'Saving...' : 'Save'}
        </Button>
        {update.isError && (
          <p className="mt-1 max-w-[10rem] text-xs text-red-600">{errorMessage(update.error)}</p>
        )}
        {update.isSuccess && !changed && <p className="mt-1 text-xs text-emerald-600">Saved</p>}
      </Td>
    </tr>
  );
}

function Thresholds() {
  const query = useSettings();
  const update = useUpdateSettings();
  const [draft, setDraft] = useState(null);

  return (
    <Card title="Decision thresholds">
      <QueryState query={query}>
        {({ settings }) => {
          const v = draft ?? {
            flaggedFrom: String(settings.flaggedFrom),
            blockedFrom: String(settings.blockedFrom),
          };
          const f = Number(v.flaggedFrom);
          const b = Number(v.blockedFrom);
          const valid = Number.isInteger(f) && Number.isInteger(b) && f >= 1 && b <= 100 && f < b;
          const changed = f !== settings.flaggedFrom || b !== settings.blockedFrom;
          return (
            <div className="flex flex-wrap items-end gap-4 text-sm">
              <label>
                <span className="block text-slate-500">Flag from score</span>
                <input
                  className={numInput}
                  type="number"
                  value={v.flaggedFrom}
                  onChange={(e) => setDraft({ ...v, flaggedFrom: e.target.value })}
                />
              </label>
              <label>
                <span className="block text-slate-500">Block from score</span>
                <input
                  className={numInput}
                  type="number"
                  value={v.blockedFrom}
                  onChange={(e) => setDraft({ ...v, blockedFrom: e.target.value })}
                />
              </label>
              <Button
                disabled={!valid || !changed || update.isPending}
                onClick={() =>
                  update.mutate(
                    { flaggedFrom: f, blockedFrom: b },
                    { onSuccess: () => setDraft(null) },
                  )
                }
              >
                Save thresholds
              </Button>
              <p className="text-xs text-slate-500">
                Below {f}: approved · {f}–{b - 1}: flagged · {b}+: blocked
              </p>
              {!valid && (
                <p className="text-xs text-red-600">
                  Flag threshold must be lower than the block threshold.
                </p>
              )}
              {update.isError && (
                <p className="text-xs text-red-600">{errorMessage(update.error)}</p>
              )}
            </div>
          );
        }}
      </QueryState>
    </Card>
  );
}

export default function Rules() {
  const query = useRules();
  return (
    <>
      <PageHeader
        title="Rules"
        subtitle="Edits apply to the next transaction scored. Past decisions are not rewritten."
      />
      <Thresholds />
      <Card className="mt-4">
        <QueryState query={query}>
          {(d) => (
            <div className="-mx-4 -mt-4 overflow-x-auto">
              <table className={tableClass}>
                <thead className={theadClass}>
                  <tr>
                    <Th>Rule</Th>
                    <Th>Enabled</Th>
                    <Th>Weight</Th>
                    <Th>Thresholds</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((r) => (
                    // Re-key on server values so the row resets after a successful save.
                    <RuleRow
                      key={`${r.key}:${r.enabled}:${r.weight}:${JSON.stringify(r.params)}`}
                      rule={r}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </QueryState>
      </Card>
    </>
  );
}
