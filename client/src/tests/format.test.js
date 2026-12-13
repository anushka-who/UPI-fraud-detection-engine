import { describe, it, expect } from 'vitest';
import { formatInr, formatRatio, formatPct, timeAgo, humanize } from '../utils/format.js';

describe('format helpers', () => {
  it('formats rupees with Indian digit grouping', () => {
    expect(formatInr(1250000)).toBe('₹12,50,000.00');
    expect(formatInr(null)).toBe('-');
  });
  it('formats ratios and shows a dash when undefined', () => {
    expect(formatRatio(0.8731)).toBe('87.3%');
    expect(formatRatio(0.0123, 2)).toBe('1.23%');
    expect(formatRatio(null)).toBe('–');
    expect(formatPct(3.456)).toBe('3.5%');
  });
  it('describes elapsed time', () => {
    const now = Date.parse('2026-06-15T10:00:00Z');
    expect(timeAgo('2026-06-15T09:59:30Z', now)).toBe('30s ago');
    expect(timeAgo('2026-06-15T09:15:00Z', now)).toBe('45m ago');
    expect(timeAgo('2026-06-15T05:00:00Z', now)).toBe('5h ago');
    expect(timeAgo('2026-06-13T10:00:00Z', now)).toBe('2d ago');
  });
  it('humanizes snake_case keys', () => {
    expect(humanize('new_device_high_amount')).toBe('new device high amount');
  });
});
