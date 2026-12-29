import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { config } from './config';
import { getDb, initDb } from './db';
import { seedDatabaseIfEmpty } from './seed';
import { authOptional, siteResolver } from './middleware';
import authRoutes from './routes/auth';
import storeRoutes from './routes/store';
import gatewayRoutes from './routes/gateway';
import adminRoutes from './routes/admin';
import { startBackgroundWorkers } from './services/fulfillment';

export async function createApp() {
  await initDb();
  await seedDatabaseIfEmpty();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // Allows inline SVG puzzle data URLs & local dev assets cleanly
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  app.use(siteResolver);
  app.use(authOptional);

  // Health Check & Runtime Diagnostics (PRD 5.4)
  app.get('/api/health', async (_req, res, next) => {
    try {
      const db = getDb();
      const ok = await db.prepare('SELECT 1 as ok').get();
      res.json({
        status: 'ok',
        service: 'bangdream-official-store',
        db: Boolean(ok),
        dialect: db.dialect,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Modular API Routers
  app.use('/api', authRoutes);
  app.use('/api', storeRoutes);
  app.use('/', gatewayRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve static built frontend if present (unified production deployment)
  const distClient = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(distClient)) {
    app.use(express.static(distClient));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/gateway') || req.path.startsWith('/mock-game')) {
        next();
        return;
      }
      res.sendFile(path.join(distClient, 'index.html'));
    });
  }

  // Centralized error handler (never leaks stack traces in prod)
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[ServerError]', err?.message || err);
    res.status(err?.status || 500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: config.nodeEnv === 'development' ? err?.message : '服务繁忙，请稍后重试',
    });
  });

  return app;
}

if (require.main === module) {
  (async () => {
    const app = await createApp();
    startBackgroundWorkers();
    const host = process.env.HOST || '0.0.0.0';
    app.listen(config.port, host, () => {
      console.log(`[BanG Dream! STORE] API Server listening on http://${host}:${config.port}`);
      console.log(`[BanG Dream! STORE] CN Host: ${config.cnSiteHost} | Global Host: ${config.globalSiteHost}`);
    });
  })().catch((err) => {
    console.error('[Fatal] Failed to start server:', err);
    process.exit(1);
  });
}
