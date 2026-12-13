import { humanize } from '../utils/format.js';
import { scoreColor } from './ui.jsx';

/** The "why": every fired rule with its weight and the concrete evidence behind it. */
export default function RuleBreakdown({ rules = [], score }) {
  if (!rules.length) {
    return <p className="text-sm text-slate-500">No rules fired. This payment looked normal.</p>;
  }
  const max = Math.max(...rules.map((r) => r.weight), 1);
  return (
    <div>
      <ul className="space-y-2.5">
        {rules.map((r) => (
          <li
            key={r.key}
            className="rounded-md border border-slate-100 p-2.5 dark:border-slate-800"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium capitalize">{humanize(r.key)}</span>
              <span className="text-sm font-semibold tabular-nums">+{r.weight}</span>
            </div>
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full bg-indigo-500"
                style={{ width: `${(r.weight / max) * 100}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{r.detail}</p>
          </li>
        ))}
      </ul>
      {score != null && (
        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
          <span className="text-slate-500">
            Total (capped at 100){' '}
            {rules.reduce((s, r) => s + r.weight, 0) > 100 && '· raw sum exceeds cap'}
          </span>
          <span className="flex items-center gap-2 font-semibold">
            <span className={`h-2.5 w-2.5 rounded-full ${scoreColor(score)}`} />
            {score} / 100
          </span>
        </div>
      )}
    </div>
  );
}
