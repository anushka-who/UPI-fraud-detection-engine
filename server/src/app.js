import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { isDbUp } from './config/db.js';
import { notFound, errorHandler } from './middleware/error.js';
import apiRoutes from './routes/index.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.use(express.json({ limit: '100kb' }));

  // Public, unauthenticated: used by monitors and by the client's placeholder check.
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      db: isDbUp() ? 'up' : 'down',
      uptimeSec: Math.round(process.uptime()),
    });
  });
  app.use('/api', apiRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
