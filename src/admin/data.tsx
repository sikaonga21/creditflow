import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { LoanRequest, WorkbookData } from '../../shared/types.ts';
import { api, ApiError } from '../lib/api.ts';
import { uploadWorkbook as sendWorkbook } from '../lib/directUpload.ts';

interface AdminData {
  wb: WorkbookData;
  requests: LoanRequest[];
  reloading: boolean;
  notice: string;
  reload: () => Promise<void>;
  refreshRequests: () => Promise<void>;
  saveRequest: (id: string, patch: Partial<Pick<LoanRequest, 'status' | 'staffNote'>>) => Promise<void>;
  /** Shows a request the server just saved (a new client, or a decision). */
  putRequest: (r: LoanRequest) => void;
  /** Staff member signed in. */
  username: string;
  flash: (msg: string) => void;
  /** On Vercel staff upload the workbook after saving it; on a server the site reads the file itself. */
  canUpload: boolean;
  /** Progress text while a workbook upload is running, otherwise null. */
  uploading: string | null;
  uploadWorkbook: (file: File) => Promise<void>;
}

const Ctx = createContext<AdminData | null>(null);

export function useAdmin(): AdminData {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAdmin outside AdminDataProvider');
  return v;
}

const POLL_MS = 60_000;

export function AdminDataProvider({ children, canUpload, username, onSignedOut, fallback, errorView }: {
  children: ReactNode;
  canUpload: boolean;
  username: string;
  onSignedOut: () => void;
  fallback: ReactNode;
  /** `upload` is set when the workbook can be uploaded here (e.g. none has been uploaded yet). */
  errorView: (message: string, retry: () => void, upload: { run: (file: File) => Promise<void>; busy: string | null } | null) => ReactNode;
}) {
  const [wb, setWb] = useState<WorkbookData | null>(null);
  const [requests, setRequests] = useState<LoanRequest[]>([]);
  const [error, setError] = useState('');
  const [reloading, setReloading] = useState(false);
  const [notice, setNotice] = useState('');
  const [uploading, setUploading] = useState<string | null>(null);
  const modified = useRef<string | null>(null);

  const handle = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) onSignedOut();
    else setError(e instanceof Error ? e.message : 'Could not load data.');
  }, [onSignedOut]);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 4000);
  }, []);

  const accept = (data: WorkbookData) => {
    modified.current = data.source.modifiedAt;
    setWb(data);
    setError('');
  };

  const refreshRequests = useCallback(async () => {
    try { setRequests(await api<LoanRequest[]>('/api/admin/loan-requests')); } catch (e) { handle(e); }
  }, [handle]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [data] = await Promise.all([api<WorkbookData>('/api/admin/workbook'), refreshRequests()]);
      accept(data);
    } catch (e) { handle(e); }
  }, [handle, refreshRequests]);

  useEffect(() => { void load(); }, [load]);

  // Pick up changes when someone saves the Excel file, and new website requests.
  useEffect(() => {
    const id = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const src = await api<WorkbookData['source']>('/api/admin/workbook/source');
        if (modified.current && src.modifiedAt !== modified.current) {
          accept(await api<WorkbookData>('/api/admin/workbook'));
          flash('Updated with the latest changes from Excel.');
        }
        await refreshRequests();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) onSignedOut();
      }
    }, POLL_MS);
    return () => window.clearInterval(id);
  }, [onSignedOut, refreshRequests]);

  const reload = useCallback(async () => {
    setReloading(true);
    try {
      const [data] = await Promise.all([api<WorkbookData>('/api/admin/workbook/reload', { method: 'POST' }), refreshRequests()]);
      accept(data);
      flash('Reloaded from the Excel file.');
    } catch (e) { handle(e); } finally { setReloading(false); }
  }, [handle, refreshRequests]);

  const uploadWorkbook = useCallback(async (file: File) => {
    // Any error message stays up until the new workbook is accepted (accept clears it).
    setUploading('Uploading… 0%');
    try {
      const pathname = await sendWorkbook(file, (done) => setUploading(`Uploading… ${Math.round(done * 100)}%`));
      setUploading('Checking the workbook…');
      accept(await api<WorkbookData>('/api/admin/workbook/import', {
        method: 'POST', body: { pathname, fileName: file.name, lastModified: file.lastModified },
      }));
      flash(`Now showing ${file.name}.`);
    } catch (e) { handle(e); } finally { setUploading(null); }
  }, [handle]);

  const saveRequest = useCallback(async (id: string, patch: Partial<Pick<LoanRequest, 'status' | 'staffNote'>>) => {
    const updated = await api<LoanRequest>(`/api/admin/loan-requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
    setRequests((all) => all.map((r) => (r.id === id ? updated : r)));
  }, []);

  const putRequest = useCallback((r: LoanRequest) => {
    setRequests((all) => (all.some((x) => x.id === r.id) ? all.map((x) => (x.id === r.id ? r : x)) : [r, ...all]));
  }, []);

  if (!wb) {
    if (!error) return <>{fallback}</>;
    return <>{errorView(error, () => void load(), canUpload ? { run: uploadWorkbook, busy: uploading } : null)}</>;
  }

  return (
    <Ctx.Provider value={{
      wb, requests, reloading, notice, reload, refreshRequests, saveRequest, putRequest, username, flash, canUpload, uploading, uploadWorkbook,
    }}>
      {error && <div className="admin-error-bar" role="alert">{error}</div>}
      {children}
    </Ctx.Provider>
  );
}
