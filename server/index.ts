// CreditFlow API server.
//   /api/public/*  what the public website may see (products, rates, contact) + loan requests
//   /api/auth/*    admin sign-in / sign-out
//   /api/admin/*   everything in the workbook, for signed-in staff only
// In production it also serves the built React site from dist/.
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { PublicInfo, WorkbookData } from '../shared/types.ts';
import {
  adminConfigured, checkCredentials, clearSession, rateLimit, requireAdmin, sessionUser, setSession,
} from './auth.ts';
import { MAX_TOTAL_BYTES } from '../shared/application.ts';
import { TooLargeError } from './errors.ts';
import { addRequest, listRequests, updateRequest, validateRequest, ValidationError } from './requests.ts';
import { filePath, readMultipart, validateFiles } from './uploads.ts';
import { getWorkbook, WorkbookError, workbookPath } from './workbook.ts';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '20kb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

/** Wraps async route handlers so errors reach the error middleware. */
const route = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };

function publicInfo(wb: WorkbookData): PublicInfo {
  const s = wb.settings;
  return {
    businessName: s.businessName,
    address: s.address,
    phone: s.phone,
    licenceNumber: s.licenceNumber,
    processingFeeRate: s.processingFeeRate,
    products: s.products,
    collateralRules: s.collateralRules,
    frequencies: wb.lists.frequencies,
    customerTypes: wb.lists.customerTypes,
    idTypes: wb.lists.idTypes,
    sectors: wb.lists.sectors,
    genders: wb.lists.genders.filter((g) => g !== 'N/A'),
    paymentMethods: wb.lists.paymentMethods,
    ownershipDocs: wb.lists.ownershipDocs,
  };
}

// ---------- public ----------

app.get('/api/public/info', route(async (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  res.json(publicInfo(await getWorkbook()));
}));

// Checks the typed answers before the visitor spends data uploading documents.
app.post('/api/public/loan-requests/check',
  rateLimit(60, 15 * 60_000, 'Too many attempts. Please wait a few minutes.'),
  route(async (req, res) => {
    validateRequest(req.body, publicInfo(await getWorkbook()));
    res.json({ ok: true });
  }));

// The application itself: multipart form with a JSON "data" field and the documents.
app.post('/api/public/loan-requests',
  rateLimit(10, 60 * 60_000, 'Too many applications from this connection. Please call us instead.'),
  route(async (req, res) => {
    const form = await readMultipart(req, MAX_TOTAL_BYTES + 256 * 1024);
    const data = form.get('data');
    if (typeof data !== 'string' || data.length > 20_000) throw new ValidationError({}, 'Invalid request.');
    const input = validateRequest(JSON.parse(data), publicInfo(await getWorkbook()));
    const files = await validateFiles(form);
    const saved = await addRequest(input, files);
    res.status(201).json({ reference: saved.id });
  }));

// ---------- auth ----------

app.post('/api/auth/login',
  rateLimit(10, 15 * 60_000, 'Too many sign-in attempts. Try again in 15 minutes.'),
  (req, res) => {
    if (!adminConfigured()) {
      res.status(503).json({ error: 'Admin sign-in is not set up. Add ADMIN_USERNAME, ADMIN_PASSWORD and SESSION_SECRET to .env.' });
      return;
    }
    const { username, password } = (req.body ?? {}) as { username?: unknown; password?: unknown };
    if (typeof username !== 'string' || typeof password !== 'string' || !checkCredentials(username, password)) {
      res.status(401).json({ error: 'Wrong username or password.' });
      return;
    }
    setSession(req, res, username);
    res.json({ username });
  });

app.post('/api/auth/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = adminConfigured() ? sessionUser(req) : null;
  if (!user) { res.status(401).json({ error: 'Not signed in.' }); return; }
  res.json({ username: user });
});

// ---------- admin ----------

const admin = express.Router();
admin.use(requireAdmin);
admin.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

admin.get('/workbook', route(async (_req, res) => { res.json(await getWorkbook()); }));
// Cheap poll target: re-reads the file only if it was saved since the last load.
admin.get('/workbook/source', route(async (_req, res) => { res.json((await getWorkbook()).source); }));
admin.post('/workbook/reload', route(async (_req, res) => { res.json(await getWorkbook(true)); }));
admin.get('/loan-requests', route(async (_req, res) => {
  const all = await listRequests();
  res.json(all.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
}));
// One uploaded document. Both ids are looked up in the saved request before touching the disk.
admin.get('/loan-requests/:id/files/:fileId', route(async (req, res) => {
  const r = (await listRequests()).find((x) => x.id === req.params.id);
  const f = r?.files.find((x) => x.id === req.params.fileId);
  if (!r || !f) { res.status(404).json({ error: 'Document not found.' }); return; }
  const ascii = f.name.replace(/[^ -~]/g, '_').replace(/"/g, '');
  res.setHeader('Content-Type', f.type);
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`);
  // Images get a locked-down policy; Chrome's PDF viewer needs the default.
  if (f.type !== 'application/pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
  res.sendFile(filePath(r.id, f), { cacheControl: false, lastModified: false });
}));
admin.patch('/loan-requests/:id', route(async (req, res) => {
  const updated = await updateRequest(String(req.params.id), req.body ?? {});
  if (!updated) { res.status(404).json({ error: 'Request not found.' }); return; }
  res.json(updated);
}));
app.use('/api/admin', admin);

app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found.' }); });

// ---------- built website (production) ----------

const dist = path.resolve(process.cwd(), 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/.*/, (_req, res) => { res.sendFile(path.join(dist, 'index.html')); });
}

// ---------- errors ----------

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message, fields: err.fields });
  } else if (err instanceof TooLargeError) {
    res.status(413).json({ error: 'Your documents are too large together. Please send smaller photos or fewer pages.' });
  } else if (err instanceof WorkbookError) {
    console.error(`[workbook] ${err.message}`);
    res.status(503).json({ error: err.message });
  } else if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Invalid request.' });
  } else {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
});

const port = Number(process.env.PORT ?? 3010);
const host = process.env.HOST ?? '127.0.0.1';
app.listen(port, host, () => {
  console.log(`CreditFlow on http://${host}:${port}  (workbook: ${workbookPath()})`);
  if (!adminConfigured()) console.warn('Admin sign-in disabled: set ADMIN_USERNAME, ADMIN_PASSWORD and SESSION_SECRET in .env');
  getWorkbook().catch((e: Error) => console.error(`[workbook] ${e.message}`));
});
