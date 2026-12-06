import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Application, WorkbookData } from '../../../shared/types.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, EmptyState, Facts, Meter, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, dash, date, money, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';
import { collateralColumns } from './Collateral.tsx';

export function applicationColumns(wb: WorkbookData): Column<Application>[] {
  const assessment = new Map(wb.assessments.map((a) => [a.applicationId, a]));
  return [
    { key: 'id', header: 'ID', value: (a) => a.id },
    { key: 'date', header: 'Date', value: (a) => a.date, kind: 'date' },
    { key: 'customer', header: 'Customer', value: (a) => a.customerName, render: (a) => <b>{a.customerName}</b>, minWidth: 150 },
    { key: 'product', header: 'Product', value: (a) => a.productCode },
    { key: 'amount', header: 'Amount', value: (a) => a.amount, kind: 'money', sum: true },
    { key: 'total', header: 'Total repayable', value: (a) => a.totalRepayable, kind: 'money', sum: true },
    { key: 'frequency', header: 'Repayment', value: (a) => a.frequency },
    { key: 'officer', header: 'Officer', value: (a) => a.officer },
    { key: 'grade', header: 'Risk grade', value: (a) => assessment.get(a.id)?.riskGrade ?? '', render: (a) => <StatusBadge status={assessment.get(a.id)?.riskGrade ?? ''} /> },
    { key: 'decision', header: 'Decision', value: (a) => assessment.get(a.id)?.decision ?? '', render: (a) => <StatusBadge status={assessment.get(a.id)?.decision ?? ''} /> },
    { key: 'stage', header: 'Stage', value: (a) => a.stage, render: (a) => <StatusBadge status={a.stage} /> },
    { key: 'check', header: 'Record check', value: (a) => a.recordCheck, render: (a) => <StatusBadge status={a.recordCheck} /> },
  ];
}

export default function ApplicationsPage() {
  const { wb } = useAdmin();
  const navigate = useNavigate();
  const awaiting = wb.applications.filter((a) => /awaiting/i.test(a.stage)).length;
  return (
    <>
      <PageHeader title="Applications" subtitle={`${count(wb.applications.length)} applications · ${count(awaiting)} awaiting collateral, decision or disbursement`} />
      <DataTable
        rows={wb.applications}
        columns={applicationColumns(wb)}
        rowKey={(a) => a.id}
        onRowClick={(a) => navigate(`/admin/applications/${a.id}`)}
        filters={['stage', 'product', 'officer']}
        initialSort={{ key: 'date', dir: 'desc' }}
        csvName="applications"
        emptyText="No applications yet."
      />
    </>
  );
}

const score = (v: number | null) => (v === null ? '–' : <Meter value={v / 5} label={`${v} / 5`} />);

export function ApplicationDetail() {
  const { id } = useParams();
  const { wb } = useAdmin();
  const a = wb.applications.find((x) => x.id === id);
  if (!a) return <EmptyState title="Application not found" text={<Link to="/admin/applications">Back to applications</Link>} />;
  const s = wb.assessments.find((x) => x.applicationId === a.id);
  const items = wb.collateral.filter((k) => k.applicationId === a.id);
  const loan = wb.loans.find((l) => l.applicationId === a.id);
  const st = wb.settings;

  return (
    <>
      <PageHeader
        title={`${a.id} · ${a.customerName}`}
        badge={<StatusBadge status={a.stage} />}
        subtitle={<>Applied {date(a.date)} · officer {dash(a.officer)} · <Link to={`/admin/customers/${a.customerId}`}>{a.customerId}</Link>{loan && <> · loan <Link to={`/admin/loans/${loan.id}`}>{loan.id}</Link></>}</>}
        actions={<Link to="/admin/applications" className="btn btn-ghost btn-sm"><ArrowLeft size={15} /> Applications</Link>}
      />
      <div className="kpi-grid">
        <StatTile label="Amount requested" value={money(a.amount)} />
        <StatTile label="Total repayable" value={money(a.totalRepayable)} hint={`${pct(a.rate, 0)} flat for ${a.termDays ?? '–'} days`} />
        <StatTile label="Instalments" value={`${a.instalments ?? '–'} × ${money(a.instalmentAmount)}`} hint={a.frequency} />
        <StatTile label="Annualised cost" value={pct(a.annualisedCost)} hint={a.annualisedCost !== null && a.annualisedCost > st.annualRateThreshold ? `Above the ${pct(st.annualRateThreshold, 0)} reference rate` : undefined} tone={a.annualisedCost !== null && a.annualisedCost > st.annualRateThreshold ? 'warn' : undefined} />
      </div>

      <div className="grid-2col">
        <Card title="Pricing">
          <Facts items={[
            ['Product', a.productCode], ['Purpose', a.purpose], ['Term', a.termDays !== null ? `${a.termDays} days` : ''],
            ['Rate for term', pct(a.rate, 0)], ['Interest', money(a.interest)], ['Processing fee', money(a.fee)],
            ['Repayment', a.frequency], ['Record check', <StatusBadge status={a.recordCheck} />],
          ]} />
        </Card>
        {s ? (
          <Card title="Decision">
            <Facts items={[
              ['System recommendation', <StatusBadge status={s.recommendation} />],
              ['Decision', <StatusBadge status={s.decision || 'Pending'} />],
              ['Risk grade', <StatusBadge status={s.riskGrade} />],
              ['Credit score', s.creditScore !== null ? <Meter value={s.creditScore} label={pct(s.creditScore, 0)} /> : '–'],
              ['Decided by', s.decidedBy], ['Decision date', s.decisionDate && date(s.decisionDate)],
              ['Decline reasons', s.declineReasons], ['Override reason', s.overrideReason],
              ['Decision check', <StatusBadge status={s.decisionCheck} />],
            ]} />
          </Card>
        ) : <Card title="Decision"><p className="muted">Not assessed yet.</p></Card>}
      </div>

      {s && (
        <div className="grid-2col">
          <Card title="Affordability">
            <Facts items={[
              ['Monthly income (verified)', money(s.monthlyIncome)], ['Living / business costs', money(s.monthlyCosts)],
              ['Other debt repayments', money(s.otherDebt)], ['Disposable income', money(s.disposableIncome)],
              ['Repayment burden', s.repaymentBurden !== null ? <Meter value={s.repaymentBurden} label={`${pct(s.repaymentBurden)} (limit ${pct(st.maxRepaymentBurden, 0)})`} /> : '–'],
              ['Ownership & ID verified', <StatusBadge status={s.verified || 'No'} />],
              ['Officer comments', s.comments],
            ]} />
          </Card>
          <Card title="Scores and security">
            <Facts items={[
              ['Character & references', score(s.scoreCharacter)], ['Income stability', score(s.scoreIncome)],
              ['Repayment history', score(s.scoreHistory)], ['Collateral quality', score(s.scoreCollateral)],
              ['Collateral items', count(s.collateralItems)], ['Market value', money(s.marketValue)],
              ['Forced-sale value', money(s.forcedSaleValue)], ['Maximum eligible loan', money(s.maxEligibleLoan)],
              ['LTV on market value', pct(s.ltvMarket)], ['LTV on forced-sale value', pct(s.ltvFsv)],
            ]} />
          </Card>
        </div>
      )}

      <h2 className="section-title">Collateral pledged</h2>
      <DataTable compact rows={items} columns={collateralColumns.filter((k) => k.key !== 'customer' && k.key !== 'app')} rowKey={(k) => k.id} emptyText="No collateral registered for this application." />
      {loan && <p className="muted" style={{ marginTop: 16 }}>Disbursed as <Link to={`/admin/loans/${loan.id}`}>{loan.id}</Link> on {date(loan.disbursementDate)}.</p>}
    </>
  );
}
