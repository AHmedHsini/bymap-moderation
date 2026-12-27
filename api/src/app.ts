import express from 'express';
import { auditRouter } from './audit/routes.js';
import { requireAuth, requireRole } from './auth/middleware.js';
import { authRouter } from './auth/routes.js';
import { campaignsRouter } from './campaigns/routes.js';
import { errorHandler, HttpError } from './errors.js';
import { City, Zone } from './models/geo.js';
import { reportsRouter } from './reports/routes.js';
import { statsRouter } from './stats/routes.js';

/** Builds the app without listening, so tests can use it directly. */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/reports', requireAuth, reportsRouter);
  app.use('/api/stats', requireAuth, statsRouter);
  app.use('/api/audit-logs', requireAuth, requireRole('admin'), auditRouter);
  app.use('/api/campaigns', requireAuth, requireRole('admin'), campaignsRouter);
  app.get('/api/cities', requireAuth, async (_req, res) => {
    res.json(await City.find().sort({ name: 1 }).select('name').lean());
  });

  app.get('/api/zones', requireAuth, async (_req, res) => {
    res.json(await Zone.find().sort({ name: 1 }).select('name cityId').lean());
  });

  app.use(() => {
    throw new HttpError(404, 'Not found');
  });
  app.use(errorHandler);
  return app;
}
