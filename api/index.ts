import type { IncomingMessage, ServerResponse } from 'http';
import { createApiApp } from '../server/createApiApp.ts';

const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  // Normalize rewritten Vercel API URLs so Express routes (/api/live-market, etc.) always match
  if (req.url) {
    const parsed = new URL(req.url, 'http://localhost');
    const rewrittenRoute = parsed.searchParams.get('__vercel_route');
    if (rewrittenRoute !== null) {
      parsed.searchParams.delete('__vercel_route');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${rewrittenRoute}${qs ? `?${qs}` : ''}`;
    } else if (!parsed.pathname.startsWith('/api')) {
      req.url = `/api${parsed.pathname}${parsed.search}`;
    }
  }

  return app(req as any, res as any);
}
