import { describe, it, expect } from 'vitest';
import { parseSseChunk } from '../api/useEventStream.js';

describe('parseSseChunk', () => {
  it('parses complete frames and ignores heartbeat comments', () => {
    const buf =
      ': connected\n\nevent: transaction\ndata: {"txnId":"a","status":"approved"}\n\n: ping\n\nevent: alert\ndata: {"riskScore":80}\n\n';
    const { events, rest } = parseSseChunk(buf);
    expect(events).toEqual([
      { name: 'transaction', data: { txnId: 'a', status: 'approved' } },
      { name: 'alert', data: { riskScore: 80 } },
    ]);
    expect(rest).toBe('');
  });

  it('keeps a partial trailing frame for the next chunk', () => {
    const first = parseSseChunk(
      'event: transaction\ndata: {"a":1}\n\nevent: transaction\ndata: {"b"',
    );
    expect(first.events).toHaveLength(1);
    const second = parseSseChunk(first.rest + ':2}\n\n');
    expect(second.events).toEqual([{ name: 'transaction', data: { b: 2 } }]);
  });

  it('skips frames with malformed JSON instead of throwing', () => {
    expect(parseSseChunk('event: x\ndata: {oops\n\n').events).toEqual([]);
  });
});
