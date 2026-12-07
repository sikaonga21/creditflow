// CreditFlow API.
//   /api/public/*  what the public website may see (products, rates, contact) + loan requests
//   /api/auth/*    admin sign-in / sign-out
//   /api/admin/*   everything in the workbook, for signed-in staff only
// server/index.ts runs it on a server or PC (and also serves the built site from dist/);
// server/vercel.ts runs it as a Vercel Function.
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { issueSignedToken } from '@vercel/blob';
import { handleUploadPresigned, type HandleUploadPresignedBody } from '@vercel/blob/client';
import { FILE_EXT, MAX_FILE_BYTES, MAX_TOTAL_BYTES } from '../shared/application.ts';
import { currentProducts } from '../shared/pricing.ts';
import type { LoanRequestInput, PublicInfo, WorkbookData } from '../shared/types.ts';
import {
  adminConfigured, checkCredentials, clearSession, rateLimit, requireAdmin, sessionUser, setSession,
} from './auth.ts';
import { auth, BlobError, blobEnabled, sendBlob, storageErrorMessage } from './blob.ts';
import { TooLargeError } from './errors.ts';
import {
  addRequest, decideRequest, getRequest, listRequests, updateRequest, validateRequest, ValidationError,
} from './requests.ts';
import {
  blobPath, filePath, readMultipart, UPLOAD_PATH, validateFiles, validateUploaded, type IncomingFile,
} from './uploads.ts';
import { getWorkbook, importWorkbook, WORKBOOK_UPLOAD, WorkbookError, workbookUploads } from './workbook.ts';

export const app = express();
app.disable('x-powered-by');
// On Vercel requests arrive through its proxy; on a server, through a local reverse proxy.
app.set('trust proxy', process.env.VERCEL ? 1 : 'loopback');
app.use(express.json({ limit: '40kb' }));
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
    // The workbook ships with a description in this cell ("Bank of Zambia / money-lender licence"):
    // show it only once it holds an actual licence number.
    licenceNumber: /\d/.test(s.licenceNumber) ? s.licenceNumber : '',
    processingFeeRate: s.processingFeeRate,
    products: currentProducts(s.products),
    collateralRules: s.collateralRules,
    frequencies: wb.lists.frequencies,
    customerTypes: wb.lists.customerTypes,
    idTypes: wb.lists.idTypes,
    sectors: wb.lists.sectors,
    genders: wb.lists.genders.filter((g) => g !== 'N/A'),
    paymentMethods: wb.lists.paymentMethods,
    ownershipDocs: wb.lists.ownershipDocs,
    directUploads: blobEnabled(),
  };
}

/**
 * Lets the browser upload one file straight to the Blob store: answers with a presigned URL
 * that only allows a PUT to that pathname, of the allowed types and size, within 15 minutes.
 * Presigned URLs work with the credentials Vercel gives a connected store by default (OIDC).
 * The pathnames contain a random folder or name, so they cannot be guessed.
 */
async function uploadUrl(
  req: Request, res: Response,
  rules: (pathname: string) => { allowedContentTypes: string[]; maximumSizeInBytes: number },
): Promise<void> {
  if (!blobEnabled()) { res.status(404).json({ error: 'Not found.' }); return; }
  const body = req.body as HandleUploadPresignedBody | undefined;
  // Only URL requests: no upload-completed callbacks are used or accepted.
  if (body?.type !== 'blob.generate-presigned-url') throw new ValidationError({}, 'Invalid request.');
  const result = await handleUploadPresigned({
    request: req,
    body,
    // Only needed to verify callbacks, which this route refuses above.
    webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || 'unused',
    getSignedToken: async (pathname) => {
      const limits = rules(pathname);
      const validUntil = Date.now() + 15 * 60_000;
      const token = await issueSignedToken({ pathname, operations: ['put'], validUntil, ...limits, ...auth() });
      return { token, urlOptions: { ...limits, validUntil, allowOverwrite: false, addRandomSuffix: false, ttlDays: 1 } };
    },
  });
  res.json(result);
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

// On Vercel: lets the browser upload one document straight to the private Blob store.
app.post('/api/public/uploads',
  rateLimit(60, 15 * 60_000, 'Too many uploads from this connection. Please wait a few minutes.'),
  route((req, res) => uploadUrl(req, res, (pathname) => {
    if (!UPLOAD_PATH.test(pathname)) throw new ValidationError({}, 'Invalid file name.');
    return { allowedContentTypes: Object.keys(FILE_EXT), maximumSizeInBytes: MAX_FILE_BYTES };
  })));

/**
 * Reads an application. On a server: a multipart form with a JSON "data" field and the documents.
 * On Vercel: JSON { data, files: [{ kind, name, pathname }] } naming the documents already uploaded.
 * `office`: entered by staff, who may leave out the appointment and the documents.
 */
async function readApplication(req: Request, info: PublicInfo, office: boolean): Promise<{ input: LoanRequestInput; files: IncomingFile[] }> {
  if (req.is('application/json')) {
    if (!blobEnabled()) throw new ValidationError({}, 'Invalid request.');
    const body = (req.body ?? {}) as { data?: unknown; files?: unknown };
    const input = validateRequest(body.data, info, { office });
    return { input, files: await validateUploaded(body.files, { required: !office }) };
  }
  const form = await readMultipart(req, MAX_TOTAL_BYTES + 256 * 1024);
  const data = form.get('data');
  if (typeof data !== 'string' || data.length > 20_000) throw new ValidationError({}, 'Invalid request.');
  const input = validateRequest(JSON.parse(data), info, { office });
  return { input, files: await validateFiles(form, { required: !office }) };
}

// The application itself.
app.post('/api/public/loan-requests',
  rateLimit(10, 60 * 60_000, 'Too many applications from this connection. Please call us instead.'),
  route(async (req, res) => {
    const { input, files } = await readApplication(req, publicInfo(await getWorkbook()), false);
    const saved = await addRequest(input, files);
    res.status(201).json({ reference: saved.id });
  }));

// ---------- auth ----------

app.post('/api/auth/login',
  rateLimit(10, 15 * 60_000, 'Too many sign-in attempts. Try again in 15 minutes.'),
  (req, res) => {
    if (!adminConfigured()) {
      res.status(503).json({ error: 'Admin sign-in is not set up. Set ADMIN_USERNAME, ADMIN_PASSWORD and SESSION_SECRET (in .env, or in the Vercel project settings).' });
      return;
    }
    const { username, password } = (req.body ?? {}) as { username?: unknown; password?: unknown };
    if (typeof username !== 'string' || typeof password !== 'string' || !checkCredentials(username, password)) {
      res.status(401).json({ error: 'Wrong username or password.' });
      return;
    }
    setSession(req, res, username);
    res.json({ username, workbookUpload: workbookUploads() });
  });

app.post('/api/auth/logout', (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = adminConfigured() ? sessionUser(req) : null;
  if (!user) { res.status(401).json({ error: 'Not signed in.' }); return; }
  res.json({ username: user, workbookUpload: workbookUploads() });
});

// ---------- admin ----------

const admin = express.Router();
admin.use(requireAdmin);
admin.use((_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

admin.get('/workbook', route(async (_req, res) => { res.json(await getWorkbook()); }));
// Cheap poll target: re-reads the workbook only if it changed since the last load.
admin.get('/workbook/source', route(async (_req, res) => { res.json((await getWorkbook()).source); }));
admin.post('/workbook/reload', route(async (_req, res) => { res.json(await getWorkbook(true)); }));
// On Vercel: staff upload the saved Excel file, which then replaces the current one.
admin.post('/workbook/upload', route((req, res) => uploadUrl(req, res, (pathname) => {
  if (!WORKBOOK_UPLOAD.test(pathname)) throw new ValidationError({}, 'Invalid file name.');
  return {
    allowedContentTypes: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'],
    maximumSizeInBytes: 100 * 1024 * 1024,
  };
})));
admin.post('/workbook/import', route(async (req, res) => {
  if (!blobEnabled()) { res.status(404).json({ error: 'Not found.' }); return; }
  const { pathname, fileName, lastModified } = (req.body ?? {}) as Record<string, unknown>;
  if (typeof pathname !== 'string') throw new ValidationError({}, 'Invalid request.');
  const name = (typeof fileName === 'string' ? fileName.split(/[\\/]/).pop()?.slice(0, 120) : '') || 'workbook.xlsx';
  const saved = typeof lastModified === 'number' && lastModified > 0 && lastModified <= Date.now() + 86_400_000
    ? new Date(lastModified) : new Date();
  res.json(await importWorkbook(pathname, name, saved.toISOString()));
}));
admin.get('/loan-requests', route(async (_req, res) => {
  const all = await listRequests();
  res.json(all.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)));
}));
// One uploaded document. Both ids are looked up in the saved request before touching storage.
admin.get('/loan-requests/:id/files/:fileId', route(async (req, res) => {
  const r = await getRequest(String(req.params.id));
  const f = r?.files.find((x) => x.id === req.params.fileId);
  if (!r || !f) { res.status(404).json({ error: 'Document not found.' }); return; }
  const ascii = f.name.replace(/[^ -~]/g, '_').replace(/"/g, '');
  res.setHeader('Content-Type', f.type);
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`);
  // Images get a locked-down policy; Chrome's PDF viewer needs the default.
  if (f.type !== 'application/pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'");
  if (blobEnabled()) {
    if (!(await sendBlob(res, blobPath(r.id, f)))) res.status(404).json({ error: 'Document not found.' });
    return;
  }
  res.sendFile(filePath(r.id, f), { cacheControl: false, lastModified: false });
}));
// Staff add a client who applies at the office or on the phone (same form, documents optional).
admin.post('/loan-requests/check', route(async (req, res) => {
  validateRequest(req.body, publicInfo(await getWorkbook()), { office: true });
  res.json({ ok: true });
}));
admin.post('/loan-requests', route(async (req, res) => {
  const { input, files } = await readApplication(req, publicInfo(await getWorkbook()), true);
  res.status(201).json(await addRequest(input, files, { source: 'Office', addedBy: sessionUser(req) ?? '' }));
}));
// Approve (with the final terms, which become the agreement) or reject. Made once, never changed.
admin.post('/loan-requests/:id/decision', route(async (req, res) => {
  const wb = await getWorkbook();
  const decided = await decideRequest(String(req.params.id), req.body, sessionUser(req) ?? '', wb.settings, wb.lists);
  if (!decided) { res.status(404).json({ error: 'Request not found.' }); return; }
  res.json(decided);
}));
admin.patch('/loan-requests/:id', route(async (req, res) => {
  const updated = await updateRequest(String(req.params.id), req.body ?? {});
  if (!updated) { res.status(404).json({ error: 'Request not found.' }); return; }
  res.json(updated);
}));
app.use('/api/admin', admin);

app.use('/api', (_req, res) => { res.status(404).json({ error: 'Not found.' }); });

// ---------- built website (server or PC; on Vercel the site is served separately) ----------

const dist = path.resolve(process.cwd(), 'dist');
if (!process.env.VERCEL && existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/.*/, (_req, res) => { res.sendFile(path.join(dist, 'index.html')); });
}

// ---------- errors ----------

app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message, fields: err.fields });
  } else if (err instanceof TooLargeError) {
    res.status(413).json({ error: 'Your documents are too large together. Please send smaller photos or fewer pages.' });
  } else if (err instanceof WorkbookError) {
    console.error(`[workbook] ${err.message}`);
    // Visitors get a plain message; the details (file paths, settings) are for staff only.
    const visitor = !req.originalUrl.startsWith('/api/admin');
    res.status(503).json({ error: visitor ? 'Loan details are not available right now. Please call us.' : err.message });
  } else if (err instanceof BlobError) {
    console.error(`[storage] ${err.message}`);
    const visitor = !req.originalUrl.startsWith('/api/admin');
    res.status(503).json({
      error: visitor ? 'Loan details are not available right now. Please call us.'
        : storageErrorMessage(err, Boolean(req.headers['x-vercel-oidc-token'])),
    });
  } else if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Invalid request.' });
  } else {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
});
