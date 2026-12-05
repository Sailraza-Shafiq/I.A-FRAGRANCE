import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, {type NextFunction, type Request as ExpressRequest, type Response as ExpressResponse} from 'express';
import {handleApiRequest} from './server/apiRouter.ts';

const PORT = Number(process.env.PORT ?? 3000);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Route all /api/* requests through the unified Web Request/Response router
  // shared with Netlify Functions (netlify/functions/api.ts).
  app.use('/api', express.raw({type: '*/*', limit: '10mb'}));
  app.use((err: unknown, req: ExpressRequest, res: ExpressResponse, next: NextFunction) => {
    if (req.path.startsWith('/api') && err && typeof err === 'object' && 'status' in err) {
      const status = Number((err as {status?: number}).status) || 400;
      const message =
        status === 413
          ? 'Request payload is too large.'
          : err instanceof Error
            ? err.message
            : 'Invalid request payload.';
      res.status(status).json({error: message});
      return;
    }
    next(err);
  });

  app.all('/api/*', async (req, res) => {
    try {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          headers.set(key, value.join(', '));
        } else {
          headers.set(key, value);
        }
      }

      const host = req.headers.host || `127.0.0.1:${PORT}`;
      const protocol = req.protocol || 'http';
      const targetUrl = `${protocol}://${host}${req.originalUrl}`;
      const method = req.method.toUpperCase();
      const hasBody =
        method !== 'GET' &&
        method !== 'HEAD' &&
        Buffer.isBuffer(req.body) &&
        req.body.length > 0;

      const webRequest = new Request(targetUrl, {
        method,
        headers,
        body: hasBody ? new Uint8Array(req.body) : undefined,
      });

      const webResponse = await handleApiRequest(webRequest, {clientIp: req.ip});

      res.status(webResponse.status);
      webResponse.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });

      const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
      res.send(responseBuffer);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error.';
      res.status(500).json({error: message});
    }
  });

  // Mount Vite dev middleware in development or static dist assets in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IA Fragrance server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start IA Fragrance server:', err);
  process.exit(1);
});
