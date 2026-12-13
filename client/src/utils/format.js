const inrFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});
const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const formatInr = (n) => (n == null ? '-' : inrFmt.format(n));
export const formatInrWhole = (n) => (n == null ? '-' : inrWhole.format(n));
export const formatInt = (n) => (n == null ? '-' : new Intl.NumberFormat('en-IN').format(n));

/** 0.8731 -> "87.3%". Null (undefined ratio, e.g. no fraud seen yet) shows an en dash. */
export const formatRatio = (r, digits = 1) => (r == null ? '–' : `${(r * 100).toFixed(digits)}%`);
export const formatPct = (p) => (p == null ? '-' : `${Number(p).toFixed(1)}%`);

export const formatTime = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      })
    : '-';

export const formatDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      })
    : '-';

export function timeAgo(iso, now = Date.now()) {
  if (!iso) return '-';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const humanize = (key) => (key ? key.replace(/_/g, ' ') : '');
