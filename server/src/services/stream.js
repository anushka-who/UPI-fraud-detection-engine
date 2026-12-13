// Server-Sent Events broadcaster: one in-memory set of open responses.
const clients = new Set();
const HEARTBEAT_MS = 25_000;

export function addClient(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no', // tell nginx-style proxies not to buffer the stream
  });
  res.write(': connected\n\n');
  clients.add(res);
  req.on('close', () => clients.delete(res));
}

export function broadcast(event, data) {
  if (clients.size === 0) return;
  const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(frame);
}

export const clientCount = () => clients.size;

// Comment frames keep idle connections alive through proxies. unref() so it never holds the
// process open.
setInterval(() => {
  for (const res of clients) res.write(': ping\n\n');
}, HEARTBEAT_MS).unref();
