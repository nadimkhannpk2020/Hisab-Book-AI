import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getServerConfig } from './server/config/env.ts';
import { createAIRouter } from './server/routes/ai.ts';
import { createAndroidDistributionRouter } from './server/routes/android.ts';
import { createHealthRouter } from './server/routes/health.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const config = getServerConfig();
const app = express();

app.use(express.json({ limit: '25mb' }));

// Play Store Privacy Policy & Android TWA Digital Asset Links
app.use('/', createAndroidDistributionRouter());

// Modular API routers
// Mounted at versioned `/api/v1/*` and backward-compatible `/api/*`
app.use('/api', createHealthRouter());
const aiRouter = createAIRouter();
app.use('/api/v1/ai', aiRouter);
app.use('/api/ai', aiRouter);

async function startServer() {
  if (!config.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `HISABBOOK AI server running at http://0.0.0.0:${config.port} (storage: ${config.storageDriver})`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start HISABBOOK AI server:', err);
  process.exit(1);
});
