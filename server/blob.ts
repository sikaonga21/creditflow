// Private Vercel Blob storage, used when the site runs on Vercel, where the disk is wiped
// between requests. Connecting a *private* Blob store to the Vercel project sets BLOB_STORE_ID
// (used with Vercel's short-lived OIDC credentials), or BLOB_READ_WRITE_TOKEN if that option
// was ticked; either works. Without them (a normal server or PC) everything stays on disk.
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Response as ExpressResponse } from 'express';
import { BlobError, BlobNotFoundError, copy, del, get, head, list, put } from '@vercel/blob';

export const blobEnabled = (): boolean => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

/** Running on Vercel without a connected store: nothing can be read or saved. */
export const blobMissing = (): boolean => Boolean(process.env.VERCEL) && !blobEnabled();

export const blobMissingMessage = (): string =>
  'Storage is not set up: connect a private Blob store to this Vercel project (Storage tab), then redeploy.';

export { BlobError };

/** What staff see when the Blob store refuses a request, with the likely fix. */
export function storageErrorMessage(err: BlobError, hadOidcToken: boolean): string {
  const detail = err.message.replace(/^Vercel Blob: /, '');
  if (/no blob credentials|oidc/i.test(detail) && !hadOidcToken && !process.env.BLOB_READ_WRITE_TOKEN) {
    return 'File storage could not sign in: Vercel did not send this project its OIDC token. In the Vercel project open '
      + 'Settings, then Security, turn on "Secure Backend Access with OIDC Federation", save, then redeploy. '
      + `(${detail})`;
  }
  return `File storage refused the request: ${detail}`;
}

const access = 'private' as const;

/**
 * Credentials for each call. On Vercel: the OIDC token that came with the request (vercel.ts
 * puts it in VERCEL_OIDC_TOKEN) and the store id, passed explicitly so the SDK does not have to
 * find the token itself, which failed in this function with "No blob credentials found".
 * Elsewhere: nothing, and the SDK uses BLOB_READ_WRITE_TOKEN.
 */
export function auth(): { oidcToken?: string; storeId?: string } {
  const oidcToken = process.env.VERCEL_OIDC_TOKEN;
  const storeId = process.env.BLOB_STORE_ID;
  return oidcToken && storeId ? { oidcToken, storeId } : {};
}

export async function exists(pathname: string): Promise<boolean> {
  try {
    await head(pathname, auth());
    return true;
  } catch (e) {
    if (e instanceof BlobNotFoundError) return false;
    throw e;
  }
}

export async function readBytes(pathname: string): Promise<Buffer | null> {
  const r = await get(pathname, { access, useCache: false, ...auth() });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}

export async function readJson<T>(pathname: string): Promise<T | null> {
  const bytes = await readBytes(pathname);
  return bytes ? (JSON.parse(bytes.toString('utf8')) as T) : null;
}

/** Reads a JSON blob unless it still has `etag`. Returns null when it does not exist. */
export async function readJsonIfChanged<T>(pathname: string, etag?: string):
Promise<{ changed: false } | { changed: true; value: T; etag: string } | null> {
  const r = await get(pathname, { access, useCache: false, ...auth(), ...(etag ? { ifNoneMatch: etag } : {}) });
  if (!r) return null;
  if (r.statusCode === 304) return { changed: false };
  if (r.statusCode !== 200 || !r.stream) return null;
  const text = await new Response(r.stream).text();
  return { changed: true, value: JSON.parse(text) as T, etag: r.blob.etag };
}

/** The first bytes of a blob (to check what it really is) and its full size. */
export async function readStart(pathname: string, n = 1024): Promise<{ bytes: Uint8Array; size: number } | null> {
  const r = await get(pathname, { access, useCache: false, ...auth() });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  const reader = r.stream.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  while (got < n) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
  }
  await reader.cancel().catch(() => undefined);
  const size = r.blob.size ?? Number(r.headers.get('content-length') ?? 0);
  return { bytes: Buffer.concat(chunks).subarray(0, n), size };
}

export async function writeJson(pathname: string, value: unknown, overwrite = true): Promise<string> {
  const r = await put(pathname, JSON.stringify(value), {
    access, contentType: 'application/json', addRandomSuffix: false, allowOverwrite: overwrite, cacheControlMaxAge: 60, ...auth(),
  });
  return r.etag;
}

export async function writeBytes(pathname: string, bytes: Uint8Array, contentType: string): Promise<void> {
  await put(pathname, Buffer.from(bytes), { access, contentType, addRandomSuffix: false, allowOverwrite: false, ...auth() });
}

/** Moves a blob (copy, then delete the original). */
export async function move(from: string, to: string, contentType: string): Promise<string> {
  const r = await copy(from, to, { access, contentType, addRandomSuffix: false, allowOverwrite: true, ...auth() });
  await del(from, auth()).catch(() => undefined);
  return r.etag;
}

export const remove = (pathnames: string[]) => (pathnames.length ? del(pathnames, auth()) : Promise.resolve());

/** Pathnames of the blobs directly under `prefix` (not in its sub-folders). */
export async function listNames(prefix: string): Promise<string[]> {
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, mode: 'folded', ...auth() });
    for (const b of page.blobs) names.push(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return names;
}

/** Pathnames of every blob under `prefix`, sub-folders included. */
export async function listAll(prefix: string): Promise<string[]> {
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, ...auth() });
    for (const b of page.blobs) names.push(b.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return names;
}

/** Streams a private blob to the response. Returns false when it does not exist. */
export async function sendBlob(res: ExpressResponse, pathname: string): Promise<boolean> {
  const r = await get(pathname, { access, useCache: false, ...auth() });
  if (!r || r.statusCode !== 200 || !r.stream) return false;
  if (r.blob.size !== null) res.setHeader('Content-Length', r.blob.size);
  await pipeline(Readable.fromWeb(r.stream as import('node:stream/web').ReadableStream), res);
  return true;
}
