import { CircleCheck } from 'lucide-react';
import { useNavigate } from 'react-router';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { EmptyState, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, date, money } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

type Rec = Record<string, string | number | null>;

function columnsFor(rows: Rec[]): Column<Rec>[] {
  const keys = rows.length ? Object.keys(rows[0]) : [];
  return keys.map((k) => {
    const base = { key: k, header: k, value: (r: Rec) => r[k] };
    if (/status/i.test(k)) return { ...base, render: (r: Rec) => <StatusBadge status={String(r[k] ?? '')} /> };
    if (/maturity|date/i.test(k)) return { ...base, kind: 'date' as const };
    if (/arrears|balance|fsv|amount/i.test(k)) return { ...base, kind: 'money' as const, sum: true };
    if (/days/i.test(k)) return { ...base, kind: 'count' as const };
    if (/phone/i.test(k)) return { ...base, render: (r: Rec) => (r[k] ? <a href={`tel:${r[k]}`} onClick={(e) => e.stopPropagation()}>{r[k]}</a> : '–') };
    return base;
  });
}

export default function ArrearsPage() {
  const { wb } = useAdmin();
  const navigate = useNavigate();
  const { overdue, maturing, release } = wb.arrears;
  const totalArrears = overdue.reduce((t, r) => t + (Number(r['Arrears']) || 0), 0);
  const open = (r: Rec) => { const id = r['Loan ID']; if (id) navigate(`/admin/loans/${id}`); };

  return (
    <>
      <PageHeader title="Arrears & follow-up" subtitle={`Daily work lists from the Arrears sheet · report date ${date(wb.settings.reportDate)}`} />
      <div className="kpi-grid">
        <StatTile label="Overdue loans" value={count(overdue.length)} tone={overdue.length ? 'bad' : undefined} />
        <StatTile label="Total arrears" value={money(totalArrears)} tone={totalArrears ? 'bad' : undefined} />
        <StatTile label={`Maturing within ${wb.settings.maturingSoonDays} days`} value={count(maturing.length)} tone={maturing.length ? 'warn' : undefined} />
        <StatTile label="Collateral to release" value={count(release.length)} tone={release.length ? 'warn' : undefined} />
      </div>

      <h2 className="section-title">A. Overdue loans <span className="muted">oldest arrears first</span></h2>
      {overdue.length === 0
        ? <EmptyState icon={<CircleCheck size={28} className="good-text" />} title="No overdue loans" text="Every loan is up to date as at the report date." />
        : <DataTable rows={overdue} columns={columnsFor(overdue)} rowKey={(r) => String(r['Loan ID'])} onRowClick={open} csvName="overdue-loans" />}

      <h2 className="section-title">B. Maturing soon <span className="muted">call to remind</span></h2>
      {maturing.length === 0
        ? <EmptyState title="No loans maturing soon" text={`Nothing falls due in the next ${wb.settings.maturingSoonDays} days.`} />
        : <DataTable rows={maturing} columns={columnsFor(maturing)} rowKey={(r) => String(r['Loan ID'])} onRowClick={open} csvName="maturing-loans" />}

      <h2 className="section-title">C. Collateral ready for release <span className="muted">verify ID before handing over</span></h2>
      {release.length === 0
        ? <EmptyState title="Nothing to release" text="Collateral appears here once its loan is settled or the application is declined or withdrawn." />
        : <DataTable rows={release} columns={columnsFor(release)} rowKey={(r) => String(r['Collateral ID'])} csvName="collateral-release" />}
    </>
  );
}
