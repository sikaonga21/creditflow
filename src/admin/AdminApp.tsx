import {
  ChartColumn, ExternalLink, FileText, Gem, Inbox, Landmark, LayoutDashboard, ListChecks, LogOut, Menu, Receipt,
  RefreshCw, Settings, TriangleExclamationPoint, Users, Wallet, X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { api } from '../lib/api.ts';
import { date, dateTime } from '../lib/format.ts';
import '../styles/admin.css';
import { AdminDataProvider, useAdmin } from './data.tsx';
import ApplicationsPage, { ApplicationDetail } from './pages/Applications.tsx';
import ArrearsPage from './pages/Arrears.tsx';
import CashBookPage from './pages/CashBook.tsx';
import ChecksPage from './pages/Checks.tsx';
import CollateralPage from './pages/Collateral.tsx';
import CustomersPage, { CustomerDetail } from './pages/Customers.tsx';
import DashboardPage from './pages/Dashboard.tsx';
import LoansPage, { LoanDetail } from './pages/Loans.tsx';
import RepaymentsPage from './pages/Repayments.tsx';
import ReportsPage from './pages/Reports.tsx';
import RequestsPage from './pages/Requests.tsx';
import SettingsPage from './pages/Settings.tsx';
import WorkbookUploadButton from './WorkbookUpload.tsx';

type Me = { username: string; workbookUpload: boolean };
type Auth = { status: 'checking' } | { status: 'out' } | ({ status: 'in' } & Me);

export default function AdminApp() {
  const [auth, setAuth] = useState<Auth>({ status: 'checking' });

  useEffect(() => {
    document.title = 'Admin | CreditFlow';
    api<Me>('/api/auth/me')
      .then((u) => setAuth({ status: 'in', ...u }))
      .catch(() => setAuth({ status: 'out' }));
  }, []);

  const signedOut = useCallback(() => setAuth({ status: 'out' }), []);

  if (auth.status === 'checking') return <FullPageSpinner />;
  if (auth.status === 'out') return <LoginPage onSignedIn={(u) => setAuth({ status: 'in', ...u })} />;

  return (
    <AdminDataProvider
      canUpload={auth.workbookUpload}
      username={auth.username}
      onSignedOut={signedOut}
      fallback={<FullPageSpinner label="Reading the Excel workbook…" />}
      errorView={(message, retry, upload) => (
        <div className="admin-center">
          <div className="login-card">
            <img src="/brand/logo.png" alt="CreditFlow" className="login-logo" />
            <p className="notice bad" role="alert">{message}</p>
            {upload && <WorkbookUploadButton upload={upload.run} busy={upload.busy} className="btn btn-primary" />}
            <button type="button" className={upload ? 'btn btn-ghost' : 'btn btn-primary'} onClick={retry}><RefreshCw size={16} /> Try again</button>
          </div>
        </div>
      )}
    >
      <Shell username={auth.username} onSignedOut={signedOut} />
    </AdminDataProvider>
  );
}

function FullPageSpinner({ label }: { label?: string }) {
  return (
    <div className="admin-center">
      <div style={{ display: 'grid', justifyItems: 'center', gap: 14 }}>
        <div className="spinner" aria-hidden />
        <p className="muted">{label ?? 'Loading…'}</p>
      </div>
    </div>
  );
}

function LoginPage({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onSignedIn(await api<Me>('/api/auth/login', { method: 'POST', body: { username, password } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-center login-bg">
      <form className="login-card" onSubmit={submit}>
        <img src="/brand/logo.png" alt="CreditFlow" className="login-logo" />
        <h1>Staff sign-in</h1>
        <p className="muted">Loan book, customers and reports from the CreditFlow workbook.</p>
        <label className="field">
          <span>Username</span>
          <input className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
        </label>
        <label className="field">
          <span>Password</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="notice bad" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <Link to="/" className="back-link">← Back to the website</Link>
      </form>
    </div>
  );
}

function Shell({ username, onSignedOut }: { username: string; onSignedOut: () => void }) {
  const { wb, requests, reload, reloading, notice, canUpload, uploading, uploadWorkbook } = useAdmin();
  const [navOpen, setNavOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setNavOpen(false), [location.pathname]);

  const failing = wb.checks.filter((c) => c.result === 'ERROR').length;
  const review = wb.checks.filter((c) => c.result === 'REVIEW').length;
  const newRequests = requests.filter((r) => r.status === 'New').length;
  const openLoans = wb.loans.filter((l) => !/settled|written off/i.test(l.status)).length;

  const groups: { title: string; items: { to: string; label: string; icon: typeof Users; count?: number; alert?: boolean }[] }[] = [
    { title: 'Overview', items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/admin/requests', label: 'Loan requests', icon: Inbox, count: newRequests, alert: newRequests > 0 },
    ] },
    { title: 'Lending', items: [
      { to: '/admin/customers', label: 'Customers', icon: Users, count: wb.customers.length },
      { to: '/admin/applications', label: 'Applications', icon: FileText, count: wb.applications.length },
      { to: '/admin/collateral', label: 'Collateral', icon: Gem, count: wb.collateral.length },
      { to: '/admin/loans', label: 'Loans', icon: Landmark, count: openLoans },
      { to: '/admin/repayments', label: 'Repayments', icon: Receipt, count: wb.repayments.length },
    ] },
    { title: 'Money', items: [
      { to: '/admin/cash-book', label: 'Cash book', icon: Wallet, count: wb.transactions.length },
      { to: '/admin/reports', label: 'Reports', icon: ChartColumn },
    ] },
    { title: 'Control', items: [
      { to: '/admin/arrears', label: 'Arrears & follow-up', icon: TriangleExclamationPoint, count: wb.arrears.overdue.length, alert: wb.arrears.overdue.length > 0 },
      { to: '/admin/checks', label: 'System checks', icon: ListChecks, count: failing + review || undefined, alert: failing > 0 },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ] },
  ];

  async function signOut() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    onSignedOut();
  }

  return (
    <div className={`admin${navOpen ? ' nav-open' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src="/brand/logo.png" alt="CreditFlow" />
          <button type="button" className="btn btn-ghost btn-icon sidebar-close" onClick={() => setNavOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav aria-label="Admin">
          {groups.map((g) => (
            <div key={g.title} className="nav-group">
              <p className="nav-title">{g.title}</p>
              {g.items.map((it) => (
                <NavLink key={it.to} to={it.to} end={it.to === '/admin'} className="nav-item">
                  <it.icon size={18} aria-hidden />
                  <span>{it.label}</span>
                  {it.count ? <span className={`nav-count${it.alert ? ' alert' : ''}`}>{it.count}</span> : null}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <a href="/" target="_blank" rel="noreferrer" className="nav-item"><ExternalLink size={18} aria-hidden /> <span>View website</span></a>
          <button type="button" className="nav-item" onClick={signOut}><LogOut size={18} aria-hidden /> <span>Sign out ({username})</span></button>
        </div>
      </aside>
      <div className="sidebar-scrim" onClick={() => setNavOpen(false)} aria-hidden />

      <div className="admin-main">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-icon menu-btn" onClick={() => setNavOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="source">
            <span className="source-dot" aria-hidden />
            <span>
              <b>{wb.source.fileName}</b>
              <span className="muted"> · saved {dateTime(wb.source.modifiedAt)} · report date {date(wb.settings.reportDate)}</span>
            </span>
          </div>
          {canUpload && <WorkbookUploadButton upload={uploadWorkbook} busy={uploading} />}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reload()} disabled={reloading || uploading !== null}>
            <RefreshCw size={15} className={reloading ? 'spin' : ''} aria-hidden /> {reloading ? 'Reloading…' : 'Reload'}
          </button>
        </header>
        {notice && <div className="toast" role="status">{notice}</div>}
        <main className="admin-content">
          <Routes>
            <Route index element={<DashboardPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="customers/:id" element={<CustomerDetail />} />
            <Route path="applications" element={<ApplicationsPage />} />
            <Route path="applications/:id" element={<ApplicationDetail />} />
            <Route path="collateral" element={<CollateralPage />} />
            <Route path="loans" element={<LoansPage />} />
            <Route path="loans/:id" element={<LoanDetail />} />
            <Route path="repayments" element={<RepaymentsPage />} />
            <Route path="cash-book" element={<CashBookPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="arrears" element={<ArrearsPage />} />
            <Route path="checks" element={<ChecksPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<div className="panel panel-body">Page not found. <Link to="/admin">Go to the dashboard</Link></div>} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
