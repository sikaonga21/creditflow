import { useNavigate } from 'react-router';
import type { Repayment } from '../../../shared/types.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { PageHeader, StatTile } from '../../components/ui.tsx';
import { count, money } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

export const repaymentColumns: Column<Repayment>[] = [
  { key: 'receipt', header: 'Receipt', value: (r) => r.receiptNo },
  { key: 'date', header: 'Date', value: (r) => r.date, kind: 'date' },
  { key: 'loan', header: 'Loan', value: (r) => r.loanId },
  { key: 'customer', header: 'Customer', value: (r) => r.customer, render: (r) => <b>{r.customer}</b>, minWidth: 140 },
  { key: 'type', header: 'Entry type', value: (r) => r.entryType },
  { key: 'amount', header: 'Amount', value: (r) => r.amount, kind: 'money', sum: true },
  { key: 'method', header: 'Method', value: (r) => r.method },
  { key: 'reference', header: 'Reference', value: (r) => r.reference },
  { key: 'toInterest', header: 'To interest', value: (r) => r.toInterest, kind: 'money', sum: true },
  { key: 'toPrincipal', header: 'To principal', value: (r) => r.toPrincipal, kind: 'money', sum: true },
  { key: 'excess', header: 'Excess', value: (r) => r.excess, kind: 'money', sum: true },
  { key: 'balance', header: 'Balance after', value: (r) => r.balanceAfter, kind: 'money' },
  { key: 'by', header: 'Received by', value: (r) => r.receivedBy },
  { key: 'check', header: 'Entry check', value: (r) => r.entryCheck, render: (r) => <StatusBadge status={r.entryCheck} /> },
];

export default function RepaymentsPage() {
  const { wb } = useAdmin();
  const navigate = useNavigate();
  const cash = wb.repayments.filter((r) => r.isCash);
  const total = (rows: Repayment[]) => rows.reduce((t, r) => t + r.amount, 0);
  const month = (wb.settings.reportDate ?? '').slice(0, 7);
  const thisMonth = cash.filter((r) => (r.date ?? '').startsWith(month));
  return (
    <>
      <PageHeader title="Repayments" subtitle={`${count(wb.repayments.length)} entries · receipts, waivers, write-offs and collateral sales`} />
      <div className="kpi-grid">
        <StatTile label="Cash received (all time)" value={money(total(cash))} />
        <StatTile label="Received this month" value={money(total(thisMonth))} hint={`${count(thisMonth.length)} receipts`} />
        <StatTile label="Interest collected" value={money(wb.repayments.reduce((t, r) => t + r.toInterest, 0))} />
        <StatTile label="Unapplied excess" value={money(wb.repayments.reduce((t, r) => t + r.excess, 0))} />
      </div>
      <DataTable
        rows={wb.repayments}
        columns={repaymentColumns}
        rowKey={(r) => `${r.receiptNo}-${r.date}-${r.loanId}-${r.amount}`}
        onRowClick={(r) => r.loanId && navigate(`/admin/loans/${r.loanId}`)}
        filters={['type', 'method']}
        initialSort={{ key: 'date', dir: 'desc' }}
        csvName="repayments"
        emptyText="No repayments recorded yet. Receipts entered on the Repayments sheet appear here."
      />
    </>
  );
}
