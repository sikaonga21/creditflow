// On Vercel, files go from the browser straight to the private file store (a Vercel Function
// accepts at most 4.5 MB per request). For each file the server hands out a presigned URL that
// allows only that upload, checks what arrived, and only then saves the application or workbook.
import { FILE_EXT, type DocumentKind } from '../../shared/application.ts';
import { ApiError } from './api.ts';

export interface UploadedDocument { kind: DocumentKind; name: string; pathname: string }

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function send(pathname: string, file: File, handleUploadUrl: string, contentType: string, onProgress: (loaded: number) => void) {
  const { uploadPresigned } = await import('@vercel/blob/client');
  try {
    const blob = await uploadPresigned(pathname, file, {
      access: 'private', handleUploadUrl, contentType, multipart: file.size > 8 * 1024 * 1024,
      onUploadProgress: ({ loaded }) => onProgress(loaded),
    });
    return blob.pathname;
  } catch {
    throw new ApiError(0, `${file.name} could not be sent. Check your connection and try again.`);
  }
}

/** Uploads an application's documents one after another, reporting overall progress (0–1). */
export async function uploadDocuments(
  files: { kind: DocumentKind; file: File }[], onProgress: (done: number) => void,
): Promise<UploadedDocument[]> {
  const folder = crypto.randomUUID();
  const total = files.reduce((sum, f) => sum + f.file.size, 0) || 1;
  const numbers: Partial<Record<DocumentKind, number>> = {};
  const out: UploadedDocument[] = [];
  let sent = 0;
  for (const { kind, file } of files) {
    const n = (numbers[kind] = (numbers[kind] ?? 0) + 1);
    const pathname = await send(`incoming/${folder}/${kind}-${n}.${FILE_EXT[file.type] ?? 'pdf'}`, file,
      '/api/public/uploads', file.type, (loaded) => onProgress(Math.min(1, (sent + loaded) / total)));
    out.push({ kind, name: file.name, pathname });
    sent += file.size;
    onProgress(sent / total);
  }
  return out;
}

/** Uploads a saved copy of the Excel workbook; the server then checks it and makes it current. */
export const uploadWorkbook = (file: File, onProgress: (done: number) => void): Promise<string> =>
  send(`workbook/incoming/${crypto.randomUUID()}.xlsx`, file, '/api/admin/workbook/upload', XLSX_TYPE,
    (loaded) => onProgress(Math.min(1, loaded / (file.size || 1))));
