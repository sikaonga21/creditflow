// Runs the CreditFlow API as a Vercel Function. scripts/build-vercel.mjs bundles this file
// into .vercel/output/functions/api.func, and its routes send every /api/* request here.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { app } from './app.ts';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  // The route passes the original path as ?__path=<rest of /api/...>. If the function sees
  // the rewritten URL (/api?__path=...), put the original back before Express routes it.
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.searchParams.has('__path')) {
    const rest = url.searchParams.get('__path') ?? '';
    url.searchParams.delete('__path');
    const pathname = url.pathname.startsWith('/api/') ? url.pathname : `/api/${rest}`;
    req.url = pathname + url.search;
  }
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
