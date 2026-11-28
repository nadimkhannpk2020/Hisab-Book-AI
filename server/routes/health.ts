import { Request, Response, Router } from 'express';
import { getServerConfig } from '../config/env.ts';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    const cfg = getServerConfig();
    res.json({
      ok: true,
      aiConfigured: cfg.geminiConfigured,
      storageDriver: cfg.storageDriver,
      supabaseReady: cfg.supabaseConfigured,
      schemaVersion: 3,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/v1/system/capabilities', (_req: Request, res: Response) => {
    const cfg = getServerConfig();
    res.json({
      apiVersion: 'v1',
      schemaVersion: 3,
      storageDriver: cfg.storageDriver,
      supabaseConfigured: cfg.supabaseConfigured,
      modules: {
        expenses: true,
        income: true,
        categories: true,
        transactions: true,
        reports: true,
        auth: true,
        family: true,
        voiceAssistant: cfg.geminiConfigured,
        billScanner: cfg.geminiConfigured,
        financialAdvisor: cfg.geminiConfigured,
        subscriptions: true,
      },
    });
  });

  return router;
}
