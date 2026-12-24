import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApiApp } from './server/createApiApp.ts';
import { getLiveMarketSnapshot } from './server/liveMarketService.ts';
import { getLiveMacroSnapshot } from './server/liveMacroService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = createApiApp();
const PORT = parseInt(process.env.PORT || '3000', 10);

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Market Mirror & Quantitative Engine running on http://0.0.0.0:${PORT}`);
    // Non-blocking background cache warm-up so first browser visit gets instant response
    setTimeout(() => {
      Promise.all([getLiveMarketSnapshot(false), getLiveMacroSnapshot(false)]).catch(() => {});
    }, 150);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
