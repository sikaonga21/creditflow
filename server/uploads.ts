// Documents uploaded with online applications (ID, statements, item photos, proof of residence).
// They are kept under data/uploads/<request id>/, outside the website folder, and are only
// served to signed-in staff through /api/admin.
import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import type { Request } from 'express';
import { DOCUMENTS, FILE_EXT, MAX_FILE_BYTES, sniffType, type DocumentKind } from '../shared/application.ts';
import type { StoredFile } from '../shared/types.ts';
import { TooLargeError, ValidationError } from './errors.ts';

const ROOT = path.resolve(process.cwd(), 'data', 'uploads');

export interface IncomingFile {
  kind: DocumentKind;
  name: string;
  type: string;
  bytes: Uint8Array;
}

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

/** Checks the uploaded documents against the rules in shared/application.ts. */
export async function validateFiles(form: FormData): Promise<IncomingFile[]> {
  const errors: Record<string, string> = {};
  const out: IncomingFile[] = [];
  for (const rule of DOCUMENTS) {
    const key = `files.${rule.kind}`;
    const files = form.getAll(rule.kind).filter((v): v is File => typeof v !== 'string' && v.size > 0);
    if (files.length === 0) { errors[key] = rule.missing; continue; }
    if (files.length > rule.maxFiles) { errors[key] = `Please send at most ${rule.maxFiles} files here.`; continue; }
    for (const f of files) {
      const name = cleanName(f.name);
      if (f.size > MAX_FILE_BYTES) { errors[key] = `${name} is larger than ${mb(MAX_FILE_BYTES)}.`; break; }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const type = sniffType(bytes);
      if (!type) { errors[key] = `${name} is not a photo (JPG, PNG, WEBP) or a PDF.`; break; }
      out.push({ kind: rule.kind, name, type, bytes });
    }
  }
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return out;
}

const folder = (requestId: string) => path.join(ROOT, requestId.replace(/[^\w-]/g, ''));

export async function storeFiles(requestId: string, files: IncomingFile[]): Promise<StoredFile[]> {
  const dir = folder(requestId);
  await mkdir(dir, { recursive: true });
  const stored: StoredFile[] = [];
  for (const f of files) {
    const id = randomBytes(8).toString('hex');
    await writeFile(path.join(dir, `${id}.${FILE_EXT[f.type]}`), f.bytes, { flag: 'wx' });
    stored.push({ id, kind: f.kind, name: f.name, type: f.type, size: f.bytes.length });
  }
  return stored;
}

export const removeFiles = (requestId: string) => rm(folder(requestId), { recursive: true, force: true });

/** Where a stored document lives. Both ids come from the saved request, never straight from the URL. */
export const filePath = (requestId: string, f: StoredFile) => path.join(folder(requestId), `${f.id}.${FILE_EXT[f.type]}`);
