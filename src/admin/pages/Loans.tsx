import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Loan, Repayment, ScheduleLine } from '../../../shared/types.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, EmptyState, Facts, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, dash, date, money, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';
import { collateralColumns } from './Collateral.tsx';
import { repaymentColumns } from './Repayments.tsx';

export const loanColumns: Column<Loan>[] = [
  { key: 'id', header: 'Loan ID', value: (l) => l.id },
  { key: 'customer', header: 'Customer', value: (l) => l.customerName, render: (l) => <b>{l.customerName}</b>, minWidth: 150 },
  { key: 'product', header: 'Product', value: (l) => l.product },
  { key: 'disbursed', header: 'Disbursed', value: (l) => l.disbursementDate, kind: 'date' },
  { key: 'principal', header: 'Principal', value: (l) => l.principal, kind: 'money', sum: true },
  { key: 'total', header: 'Total repayable', value: (l) => l.totalRepayable, kind: 'money', sum: true },
  { key: 'outstanding', header: 'Outstanding', value: (l) => l.outstanding, kind: 'money', sum: true },
  { key: 'arrears', header: 'Arrears', value: (l) => l.arrears, kind: 'money', sum: true },
  { key: 'daysOverdue', header: 'Days overdue', value: (l) => l.daysOverdue, kind: 'count' },
  { key: 'maturity', header: 'Maturity', value: (l) => l.maturityDate, kind: 'date' },
  { key: 'officer', header: 'Officer', value: (l) => l.officer },
  { key: 'status', header: 'Status', value: (l) => l.status, render: (l) => <StatusBadge status={l.status} /> },
  { key: 'bucket', header: 'Ageing', value: (l) => l.ageingBucket },
];

const scheduleColumns: Column<ScheduleLine>[] = [
  { key: 'no', header: 'Instalment', value: (s) => s.instalmentNo, render: (s) => `${s.instalmentNo} of ${s.of}` },
  { key: 'due', header: 'Due date', value: (s) => s.dueDate, kind: 'date' },
  { key: 'amount', header: 'Amount due', value: (s) => s.amountDue, kind: 'money', sum: true },
  { key: 'interest', header: 'Interest', value: (s) => s.interest, kind: 'money', sum: true },
  { key: 'principal', header: 'Principal', value: (s) => s.principal, kind: 'money', sum: true },
  { key: 'paid', header: 'Paid / credited', value: (s) => s.paid, kind: 'money', sum: true },
  { key: 'unpaid', header: 'Unpaid', value: (s) => s.unpaid, kind: 'money', sum: true },
  { key: 'status', header: 'Status', value: (s) => s.status, render: (s) => <StatusBadge status={s.status} /> },
];

export default function LoansPage() {
  const { wb } = useAdmin();
  const navigate = useNavigate();
  const open = wb.loans.filter((l) => !/settled|written off/i.test(l.status));
  const sum = (f: (l: Loan) => number) => open.reduce((t, l) => t + f(l), 0);
  return (
    <>
      <PageHeader title="Loan book" subtitle={`${count(wb.loans.length)} loans disbursed · ${count(open.length)} open`} />
      <div className="kpi-grid">
        <StatTile label="Gross outstanding" value={money(sum((l) => l.outstanding))} />
        <StatTile label="Principal outstanding" value={money(sum((l) => l.principalOutstanding))} />
        <StatTile label="Arrears" value={money(sum((l) => l.arrears))} tone={sum((l) => l.arrears) > 0 ? 'bad' : undefined} />
        <StatTile label="Loss provision" value={money(sum((l) => l.lossProvision))} />
      </div>
      <DataTable
        rows={wb.loans}
        columns={loanColumns}
        rowKey={(l) => l.id}
        onRowClick={(l) => navigate(`/admin/loans/${l.id}`)}
        filters={['status', 'product', 'officer']}
        initialSort={{ key: 'disbursed', dir: 'desc' }}
        csvName="loans"
        emptyText="No loans disbursed yet."
      />
    </>
  );
}

export function LoanDetail() {
  const { id } = useParams();
  const { wb } = useAdmin();
  const l = wb.loans.find((x) => x.id === id);
  if (!l) return <EmptyState title="Loan not found" text={<Link to="/admin/loans">Back to the loan book</Link>} />;
  const schedule = wb.schedule.filter((s) => s.loanId === l.id);
  const receipts = wb.repayments.filter((r) => r.loanId === l.id);
  const items = wb.collateral.filter((k) => k.loanId === l.id || k.applicationId === l.applicationId);
  const paidShare = l.totalRepayable ? l.totalCredits / l.totalRepayable : 0;

  return (
    <>
      <PageHeader
        title={`${l.id} · ${l.customerName}`}
        badge={<StatusBadge status={l.status} />}
        subtitle={<><Link to={`/admin/customers/${l.customerId}`}>{l.customerId}</Link> · <Link to={`/admin/applications/${l.applicationId}`}>{l.applicationId}</Link> · agreement {dash(l.agreementNo)}</>}
        actions={<Link to="/admin/loans" className="btn btn-ghost btn-sm"><ArrowLeft size={15} /> Loan book</Link>}
      />
      <div className="kpi-grid">
        <StatTile label="Outstanding balance" value={money(l.outstanding)} hint={`${pct(paidShare, 0)} of ${money(l.totalRepayable)} paid`} />
        <StatTile label="Arrears" value={money(l.arrears)} tone={l.arrears > 0 ? 'bad' : undefined} hint={l.instalmentsPastDue ? `${l.instalmentsPastDue} instalment(s) past due` : undefined} />
        <StatTile label="Days overdue" value={count(l.daysOverdue)} tone={l.daysOverdue > 0 ? 'bad' : undefined} hint={l.ageingBucket} />
        <StatTile label="Maturity" value={date(l.maturityDate)} hint={l.daysToMaturity !== null && l.daysToMaturity >= 0 ? `${l.daysToMaturity} days to go` : undefined} />
      </div>

      <div className="grid-3col">
        <Card title="Terms">
          <Facts cols={1} items={[
            ['Product', `${l.product} · ${l.termDays} days at ${pct(l.rate, 0)} flat`], ['Repayment', `${l.instalments ?? '–'} × ${money(l.instalmentAmount)} (${l.frequency})`],
            ['Principal', money(l.principal)], ['Interest charged', money(l.interest)], ['Fee', money(l.fee)],
            ['Total repayable', money(l.totalRepayable)], ['Net cash paid out', money(l.netCashOut)],
          ]} />
        </Card>
        <Card title="Disbursement">
          <Facts cols={1} items={[
            ['Agreement signed', date(l.agreementDate)], ['Signed copy given', <StatusBadge status={l.signedCopyGiven || 'No'} />],
            ['Disbursed', date(l.disbursementDate)], ['Method', l.disbursementMethod], ['Reference', l.reference],
            ['Disbursed by', l.disbursedBy], ['Officer', l.officer], ['Disbursement check', <StatusBadge status={l.disbursementCheck} />],
          ]} />
        </Card>
        <Card title="Balances and risk">
          <Facts cols={1} items={[
            ['Interest collected', money(l.interestCollected)], ['Principal collected', money(l.principalCollected)],
            ['Waived / written off', money(l.interestWaived + l.principalWrittenOff + l.interestWrittenOff)],
            ['Principal outstanding', money(l.principalOutstanding)], ['Interest outstanding', money(l.interestOutstanding)],
            ['Collateral FSV', money(l.collateralFsv)], ['LTV at disbursement', pct(l.ltvAtDisbursement)],
            ['Exposure / FSV', pct(l.exposureToFsv)], ['Loss provision', money(l.lossProvision)],
          ]} />
        </Card>
      </div>

      <h2 className="section-title">Repayment schedule</h2>
      <DataTable compact rows={schedule} columns={scheduleColumns} rowKey={(s) => `${s.loanId}-${s.instalmentNo}`} emptyText="No schedule lines." />
      <h2 className="section-title">Receipts</h2>
      <DataTable compact rows={receipts} columns={repaymentColumns.filter((c) => c.key !== 'loan' && c.key !== 'customer')} rowKey={(r: Repayment) => `${r.receiptNo}-${r.date}-${r.amount}`} emptyText="No payments recorded for this loan yet." />
      <h2 className="section-title">Collateral</h2>
      <DataTable compact rows={items} columns={collateralColumns.filter((c) => c.key !== 'customer' && c.key !== 'loan')} rowKey={(k) => k.id} emptyText="No collateral linked." />
    </>
  );
}
