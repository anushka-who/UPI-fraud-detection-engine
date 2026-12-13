import { useEffect, useRef, useState } from 'react';
import { API_BASE, TOKEN_KEY } from './client.js';

/**
 * Parse SSE text frames. Exposed for testing. Returns { events, rest } where `rest` is any
 * incomplete trailing frame to prepend to the next chunk.
 */
export function parseSseChunk(buffer) {
  const frames = buffer.split('\n\n');
  const rest = frames.pop();
  const events = [];
  for (const frame of frames) {
    let name = 'message';
    const data = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith(':')) continue; // heartbeat comment
      if (line.startsWith('event:')) name = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).trim());
    }
    if (data.length) {
      try {
        events.push({ name, data: JSON.parse(data.join('\n')) });
      } catch {
        /* ignore malformed frame */
      }
    }
  }
  return { events, rest };
}

/**
 * Subscribe to GET /api/stream. EventSource cannot send an Authorization header, so this reads
 * the stream with fetch and reconnects with a short delay if it drops.
 */
export function useEventStream(onEvent) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const ctrl = new AbortController();
    let timer;

    async function connect() {
      try {
        const res = await fetch(`${API_BASE}/stream`, {
          headers: { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        setConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parsed = parseSseChunk(buffer);
          buffer = parsed.rest;
          for (const ev of parsed.events) handler.current?.(ev);
        }
      } catch {
        /* fall through to reconnect unless we were aborted */
      }
      setConnected(false);
      if (!ctrl.signal.aborted) timer = setTimeout(connect, 2000);
    }
    connect();
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, []);

  return connected;
}
