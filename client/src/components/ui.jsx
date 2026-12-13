import { humanize } from '../utils/format.js';

const cx = (...c) => c.filter(Boolean).join(' ');

export function Card({ title, action, children, className = '' }) {
  return (
    <section
      className={cx(
        'rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900',
        className,
      )}
    >
      {(title || action) && (
        <header className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLES = {
  approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  flagged: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  blocked: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  open: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  confirmed_fraud: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  false_positive: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  normal: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  watch: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  admin: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  analyst: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
};

export function Badge({ value, label }) {
  return (
    <span
      className={cx(
        'inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium capitalize',
        STATUS_STYLES[value] ?? STATUS_STYLES.normal,
      )}
    >
      {label ?? humanize(value)}
    </span>
  );
}

export const scoreColor = (score) =>
  score >= 70 ? 'bg-red-500' : score >= 40 ? 'bg-amber-500' : 'bg-emerald-500';

export function ScoreBar({ score, className = '' }) {
  return (
    <div className={cx('flex items-center gap-2', className)} title={`Risk score ${score}`}>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className={cx('h-full', scoreColor(score))} style={{ width: `${score}%` }} />
      </div>
      <span className="w-7 text-right text-xs tabular-nums">{score}</span>
    </div>
  );
}

const BTN = {
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-indigo-300',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
  ghost:
    'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
};

export function Button({ variant = 'primary', className = '', ...props }) {
  return (
    <button
      className={cx(
        'rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed',
        BTN[variant],
        className,
      )}
      {...props}
    />
  );
}

export const Spinner = ({ label = 'Loading...' }) => (
  <div className="flex items-center gap-2 py-8 text-sm text-slate-500" role="status">
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-600" />
    {label}
  </div>
);

export const EmptyState = ({ title, hint }) => (
  <div className="py-10 text-center">
    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{title}</p>
    {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
  </div>
);

export const ErrorState = ({ message = 'Something went wrong', onRetry }) => (
  <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
    {message}
    {onRetry && (
      <button className="ml-3 underline" onClick={onRetry}>
        Retry
      </button>
    )}
  </div>
);

export function QueryState({ query, children, empty }) {
  if (query.isLoading) return <Spinner />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error?.response?.data?.error?.message || query.error?.message}
        onRetry={() => query.refetch()}
      />
    );
  }
  if (empty && empty(query.data)) return empty.element;
  return children(query.data);
}

export function Stat({ label, value, hint, tone }) {
  const tones = {
    red: 'text-red-600 dark:text-red-400',
    amber: 'text-amber-600 dark:text-amber-400',
    green: 'text-emerald-600 dark:text-emerald-400',
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={cx('mt-1 text-2xl font-semibold tabular-nums', tones[tone])}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Pagination({ page, limit, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="mt-3 flex items-center justify-between text-sm text-slate-500">
      <span>
        Page {page} of {pages} · {total} total
      </span>
      <div className="flex gap-2">
        <Button variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

export const Th = ({ children, className = '' }) => (
  <th
    className={cx(
      'px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500',
      className,
    )}
  >
    {children}
  </th>
);
export const Td = ({ children, className = '' }) => (
  <td className={cx('px-3 py-2 align-middle', className)}>{children}</td>
);
export const tableClass = 'w-full text-sm';
export const theadClass = 'border-b border-slate-200 dark:border-slate-800';
export const rowClass =
  'border-b border-slate-100 last:border-0 dark:border-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800/40';
