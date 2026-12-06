// Documents uploaded with online applications (ID, statements, item photos, proof of residence).
// On a server or PC they are sent with the form and kept under data/uploads/<request id>/.
// On Vercel the browser uploads them straight to the private Blob store (requests to a Vercel
// Function are limited to 4.5 MB) under incoming/, and they are moved to requests/<request id>/
// when the application is saved. Either way only signed-in staff can open them, through /api/admin.
import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import type { Request } from 'express';
import { DOCUMENTS, FILE_EXT, MAX_FILE_BYTES, MAX_TOTAL_BYTES, sniffType, type DocumentKind } from '../shared/application.ts';
import type { StoredFile } from '../shared/types.ts';
import * as blob from './blob.ts';
import { TooLargeError, ValidationError } from './errors.ts';

const ROOT = path.resolve(process.cwd(), 'data', 'uploads');

/** A checked document, either received with the form (bytes) or already in the Blob store (pathname). */
export type IncomingFile = { kind: DocumentKind; name: string; type: string; size: number } &
  ({ bytes: Uint8Array; pathname?: undefined } | { pathname: string; bytes?: undefined });

/** Reads a multipart/form-data body, stopping as soon as it passes maxBytes. */
export async function readMultipart(req: Request, maxBytes: number): Promise<FormData> {
  const type = req.headers['content-type'] ?? '';
  if (!type.startsWith('multipart/form-data')) throw new ValidationError({}, 'Invalid request.');
  if (Number(req.headers['content-length'] ?? 0) > maxBytes) throw new TooLargeError();
  let seen = 0;
  let tooLarge = false;
  const limiter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      seen += chunk.length;
      if (seen > maxBytes) { tooLarge = true; cb(new TooLargeError()); } else cb(null, chunk);
    },
  });
  try {
    const body = Readable.toWeb(req.pipe(limiter)) as ReadableStream<Uint8Array>;
    return await new Response(body, { headers: { 'content-type': type } }).formData();
  } catch {
    if (tooLarge) throw new TooLargeError();
    throw new ValidationError({}, 'Invalid request.');
  }
}

/** Keeps only what is safe to show: no folders, no control characters, at most 80 characters. */
function cleanName(name: string): string {
  const base = name.split(/[\/]/).pop() ?? '';
  const clean = base.replace(/[^\p{L}\p{N} ._()-]/gu, '').trim();
  return (clean.length > 80 ? clean.slice(-80) : clean) || 'document';
}

const mb = (n: number) => `${Math.round(n / 1024 / 1024)} MB`;

/**
 * Checks the documents sent with the form against the rules in shared/application.ts.
 * `required`: every kind of document must be there (the website form); staff may add none.
 */
export async function validateFiles(form: FormData, { required = true } = {}): Promise<IncomingFile[]> {
  const errors: Record<string, string> = {};
  const out: IncomingFile[] = [];
  for (const rule of DOCUMENTS) {
    const key = `files.${rule.kind}`;
    const files = form.getAll(rule.kind).filter((v): v is File => typeof v !== 'string' && v.size > 0);
    if (files.length === 0) { if (required) errors[key] = rule.missing; continue; }
    if (files.length > rule.maxFiles) { errors[key] = `Please send at most ${rule.maxFiles} files here.`; continue; }
    for (const f of files) {
      const name = cleanName(f.name);
      if (f.size > MAX_FILE_BYTES) { errors[key] = `${name} is larger than ${mb(MAX_FILE_BYTES)}.`; break; }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const type = sniffType(bytes);
      if (!type) { errors[key] = `${name} is not a photo (JPG, PNG, WEBP) or a PDF.`; break; }
      out.push({ kind: rule.kind, name, type, size: bytes.length, bytes });
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return out;
}

// ---------- direct uploads to the Blob store (Vercel) ----------

const KINDS = DOCUMENTS.map((d) => d.kind).join('|');
const EXTS = [...new Set(Object.values(FILE_EXT))].join('|');
/** The pathname the browser asks to upload to: incoming/<random folder>/<kind>-<n>.<ext> */
export const UPLOAD_PATH = new RegExp(`^incoming/[A-Za-z0-9-]{20,40}/(${KINDS})-\\d{1,2}\\.(${EXTS})$`);
/** The same after the store adds its random suffix. */
const UPLOADED_PATH = new RegExp(`^incoming/[A-Za-z0-9-]{20,40}/(${KINDS})-\\d{1,2}(-[A-Za-z0-9]+)?\\.(${EXTS})$`);

/** Checks the documents the browser uploaded to the Blob store, from their real contents. */
export async function validateUploaded(refs: unknown, { required = true } = {}): Promise<IncomingFile[]> {
  const list = (Array.isArray(refs) ? refs : []).slice(0, 40) as { kind?: unknown; name?: unknown; pathname?: unknown }[];
  const errors: Record<string, string> = {};
  const out: IncomingFile[] = [];
  let total = 0;
  for (const rule of DOCUMENTS) {
    const key = `files.${rule.kind}`;
    const files = list.filter((f) => f?.kind === rule.kind);
    if (files.length === 0) { if (required) errors[key] = rule.missing; continue; }
    if (files.length > rule.maxFiles) { errors[key] = `Please send at most ${rule.maxFiles} files here.`; continue; }
    const checked = await Promise.all(files.map(async (f) => {
      const name = cleanName(typeof f.name === 'string' ? f.name : '');
      const pathname = typeof f.pathname === 'string' ? f.pathname : '';
      const m = UPLOADED_PATH.exec(pathname);
      if (!m || m[1] !== rule.kind) return { error: 'Invalid upload. Please add the file again.' };
      const start = await blob.readStart(pathname);
      if (!start) return { error: `${name} did not finish uploading. Please add it again.` };
      if (start.size > MAX_FILE_BYTES) return { error: `${name} is larger than ${mb(MAX_FILE_BYTES)}.` };
      const type = sniffType(start.bytes);
      if (!type) return { error: `${name} is not a photo (JPG, PNG, WEBP) or a PDF.` };
      return { file: { kind: rule.kind, name, type, size: start.size, pathname } satisfies IncomingFile };
    }));
    for (const c of checked) {
      if (c.error) { errors[key] = c.error; break; }
      if (c.file) { out.push(c.file); total += c.file.size; }
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  if (total > MAX_TOTAL_BYTES) throw new TooLargeError();
  return out;
}

// ---------- saving with a request ----------

const folder = (requestId: string) => requestId.replace(/[^\w-]/g, '');
const fileName = (f: StoredFile) => `${f.id}.${FILE_EXT[f.type]}`;

/** Where a stored document lives. Both ids come from the saved request, never straight from the URL. */
export const filePath = (requestId: string, f: StoredFile) => path.join(ROOT, folder(requestId), fileName(f));
export const blobPath = (requestId: string, f: StoredFile) => `requests/${folder(requestId)}/${fileName(f)}`;

/** Gives each document its id. They are written by storeFiles once the request has its number. */
export const describeFiles = (files: IncomingFile[]): StoredFile[] =>
  files.map((f) => ({ id: randomBytes(8).toString('hex'), kind: f.kind, name: f.name, type: f.type, size: f.size }));

export async function storeFiles(requestId: string, files: IncomingFile[], stored: StoredFile[]): Promise<void> {
  if (blob.blobEnabled()) {
    await Promise.all(files.map((f, i) => (f.bytes
      ? blob.writeBytes(blobPath(requestId, stored[i]!), f.bytes, f.type)
      : blob.move(f.pathname, blobPath(requestId, stored[i]!), f.type))));
    return;
  }
  const dir = path.join(ROOT, folder(requestId));
  await mkdir(dir, { recursive: true });
  for (const [i, f] of files.entries()) {
    if (!f.bytes) throw new Error('Documents must be sent with the form on this server.');
    await writeFile(filePath(requestId, stored[i]!), f.bytes, { flag: 'wx' });
  }
}

export async function removeFiles(requestId: string): Promise<void> {
  if (blob.blobEnabled()) await blob.remove(await blob.listAll(`requests/${folder(requestId)}/`));
  else await rm(path.join(ROOT, folder(requestId)), { recursive: true, force: true });
}
