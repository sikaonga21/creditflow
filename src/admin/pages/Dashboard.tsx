import { ArrowRight, CircleAlert, Inbox } from 'lucide-react';
import { Link } from 'react-router';
import type { Kpi } from '../../../shared/types.ts';
import { ChartCard } from '../../components/charts.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, date, money, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

const GROUPS = ['Loan book', 'This month', 'Risk', 'Pipeline'];

const kpiValue = (k: Kpi) => (k.format === 'money' ? money(k.value) : k.format === 'percent' ? pct(k.value) : count(k.value));
const titleCase = (s: string) => s.toLowerCase().replace(/^./, (c) => c.toUpperCase()).replace(/\bpar\b/i, 'PAR');

function kpiTone(k: Kpi): 'bad' | 'warn' | undefined {
  if (/ARREARS|OVERDUE|PAR/.test(k.label) && k.value > 0) return 'bad';
  if (/COLLATERAL TO RELEASE|AWAITING/.test(k.label) && k.value > 0) return 'warn';
  return undefined;
}

export default function DashboardPage() {
  const { wb, requests } = useAdmin();
  const failing = wb.checks.filter((c) => c.result !== 'OK');
  const newRequests = requests.filter((r) => r.status === 'New');
  const monthly = wb.monthly.map((m) => ({ ...m, label: m.label || m.month }));
  const forecast = wb.forecast.map((f) => ({ label: /overdue/i.test(f.period) ? 'Overdue' : f.period, expected: f.expected }));
  const openLoans = wb.loans.filter((l) => !/settled|written off/i.test(l.status));
  const recentLoans = [...wb.loans].sort((a, b) => (b.disbursementDate ?? '').localeCompare(a.disbursementDate ?? '')).slice(0, 5);
  const recentReceipts = [...wb.repayments].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 5);

  const chunks: Kpi[][] = [];
  for (let i = 0; i < wb.kpis.length; i += 4) chunks.push(wb.kpis.slice(i, i + 4));

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`${wb.settings.businessName} · figures in ZMW as at ${date(wb.settings.reportDate)}`}
      />

      {failing.length > 0 && (
        <Link to="/admin/checks" className="attention">
          <CircleAlert size={18} aria-hidden />
          <span>{wb.attention || `${failing.length} system check(s) need attention`}</span>
          <ArrowRight size={16} aria-hidden />
        </Link>
      )}
      {newRequests.length > 0 && (
        <Link to="/admin/requests" className="attention info">
          <Inbox size={18} aria-hidden />
          <span>{newRequests.length} new loan request{newRequests.length > 1 ? 's' : ''} from the website</span>
          <ArrowRight size={16} aria-hidden />
        </Link>
      )}

      {chunks.map((group, i) => (
        <section key={i} className="kpi-group" aria-label={GROUPS[i] ?? 'Indicators'}>
          <h2 className="group-title">{GROUPS[i] ?? ''}</h2>
          <div className="kpi-grid">
            {group.map((k) => <StatTile key={k.label} label={titleCase(k.label)} value={kpiValue(k)} tone={kpiTone(k)} />)}
          </div>
        </section>
      ))}

      <div className="grid-2col">
        <ChartCard
          title="Money lent and collected"
          subtitle="Loans disbursed vs repayments received, by month"
          data={monthly}
          xKey="label"
          kind="bar"
          series={[{ key: 'disbursed', name: 'Disbursed' }, { key: 'repaymentsReceived', name: 'Repayments received' }]}
        />
        <ChartCard
          title="Revenue and net profit"
          subtitle="Cash basis, by month"
          data={monthly}
          xKey="label"
          kind="line"
          series={[{ key: 'revenue', name: 'Revenue' }, { key: 'netProfit', name: 'Net profit' }]}
        />
        <ChartCard title="Closing cash and bank" subtitle="End-of-month balance" data={monthly} xKey="label" kind="line" series={[{ key: 'closingCash', name: 'Closing cash' }]} />
        <ChartCard
          title="Collections expected"
          subtitle="Unpaid scheduled instalments over the next five weeks"
          data={forecast}
          xKey="label"
          kind="bar"
          series={[{ key: 'expected', name: 'Expected' }]}
        />
      </div>

      <div className="grid-3col">
        <Card title="Overdue loans" actions={<Link to="/admin/arrears" className="link-sm">All arrears</Link>}>
          {wb.arrears.overdue.length === 0 ? <p className="muted">No overdue loans. Good.</p> : (
            <ul className="mini-list">
              {wb.arrears.overdue.slice(0, 5).map((o) => (
                <li key={String(o['Loan ID'])}>
                  <Link to={`/admin/loans/${o['Loan ID']}`}><b>{o['Customer']}</b><span className="muted">{o['Loan ID']} · {o['Days overdue']} days</span></Link>
                  <span className="num bad-text">{money(Number(o['Arrears']))}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={`Maturing within ${wb.settings.maturingSoonDays} days`} actions={<Link to="/admin/arrears" className="link-sm">Work list</Link>}>
          {wb.arrears.maturing.length === 0 ? <p className="muted">No loans maturing soon.</p> : (
            <ul className="mini-list">
              {wb.arrears.maturing.slice(0, 5).map((o) => (
                <li key={String(o['Loan ID'])}>
                  <Link to={`/admin/loans/${o['Loan ID']}`}><b>{o['Customer']}</b><span className="muted">{date(String(o['Maturity'] ?? ''))} · {o['Days left']} days left</span></Link>
                  <span className="num">{money(Number(o['Balance due']))}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Collateral ready for release" actions={<Link to="/admin/collateral" className="link-sm">Register</Link>}>
          {wb.arrears.release.length === 0 ? <p className="muted">Nothing waiting to be released.</p> : (
            <ul className="mini-list">
              {wb.arrears.release.slice(0, 5).map((o) => (
                <li key={String(o['Collateral ID'])}>
                  <span><b>{o['Customer']}</b><span className="muted">{o['Type']} · {o['Location']}</span></span>
                  <span className="muted">{o['Collateral ID']}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid-2col">
        <Card title={`Latest loans (${openLoans.length} open)`} actions={<Link to="/admin/loans" className="link-sm">Loan book</Link>}>
          {recentLoans.length === 0 ? <p className="muted">No loans yet.</p> : (
            <ul className="mini-list">
              {recentLoans.map((l) => (
                <li key={l.id}>
                  <Link to={`/admin/loans/${l.id}`}><b>{l.customerName}</b><span className="muted">{l.id} · {date(l.disbursementDate)}</span></Link>
                  <span className="mini-right"><span className="num">{money(l.outstanding)}</span><StatusBadge status={l.status} /></span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Latest receipts" actions={<Link to="/admin/repayments" className="link-sm">All receipts</Link>}>
          {recentReceipts.length === 0 ? <p className="muted">No repayments recorded yet.</p> : (
            <ul className="mini-list">
              {recentReceipts.map((r, i) => (
                <li key={`${r.receiptNo}-${i}`}>
                  <span><b>{r.customer || r.loanId}</b><span className="muted">{r.entryType} · {date(r.date)} · {r.method}</span></span>
                  <span className="num">{money(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
