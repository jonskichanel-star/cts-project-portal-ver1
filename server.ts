import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  handlePortalLogin,
  handlePortalProvisionRequest,
  handlePortalSessionCheck
} from './server/portalAuth.ts';
import { handleAnalyzePoPdfRequest } from './server/poPdfAnalyzer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Server-side Portal Username & Password Authentication
  app.post('/api/auth/login', (req, res) => {
    const ipKey = req.ip || req.socket.remoteAddress || 'unknown';
    const result = handlePortalLogin(req.body, ipKey);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  app.get('/api/auth/session', (req, res) => {
    const result = handlePortalSessionCheck(req.headers.authorization);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.post('/api/auth/portal-provision', async (req, res) => {
    const result = await handlePortalProvisionRequest(req.headers.authorization);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  // Server-side PO PDF analysis endpoint using Gemini API + digital PDF text fallback
  app.post('/api/finance/analyze-po-pdf', async (req, res) => {
    const result = await handleAnalyzePoPdfRequest(req.body);
    res.status(result.status).json(result.body);
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
