import type { CashTransaction } from '../../../shared/types.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { PageHeader, StatTile } from '../../components/ui.tsx';
import { count, money } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

const columns: Column<CashTransaction>[] = [
  { key: 'voucher', header: 'Voucher', value: (t) => t.voucherNo },
  { key: 'date', header: 'Date', value: (t) => t.date, kind: 'date' },
  { key: 'category', header: 'Category', value: (t) => t.category },
  { key: 'class', header: 'Class', value: (t) => t.class },
  { key: 'description', header: 'Description', value: (t) => t.description, minWidth: 180 },
  { key: 'amount', header: 'Amount', value: (t) => t.amount, kind: 'money' },
  { key: 'effect', header: 'Cash effect', value: (t) => t.cashEffect, kind: 'money', sum: true, render: (t) => <span className={t.cashEffect < 0 ? 'bad-text' : 'good-text'}>{money(t.cashEffect)}</span> },
  { key: 'method', header: 'Method', value: (t) => t.method },
  { key: 'reference', header: 'Reference', value: (t) => t.reference },
  { key: 'loan', header: 'Related loan', value: (t) => t.relatedLoan },
  { key: 'approved', header: 'Approved by', value: (t) => t.approvedBy },
  { key: 'check', header: 'Entry check', value: (t) => t.entryCheck, render: (t) => <StatusBadge status={t.entryCheck} /> },
];

export default function CashBookPage() {
  const { wb } = useAdmin();
  const by = (cls: RegExp) => wb.transactions.filter((t) => cls.test(t.class)).reduce((s, t) => s + Math.abs(t.amount), 0);
  const position = wb.cashFlow.extras.find((e) => /current cash/i.test(e.label));
  return (
    <>
      <PageHeader title="Cash book" subtitle={`${count(wb.transactions.length)} entries · expenses, other income, capital and tax. Loan pay-outs and receipts flow in automatically.`} />
      <div className="kpi-grid">
        <StatTile label="Current cash position" value={money(position?.value ?? null)} hint={`Opening balance ${money(wb.settings.openingCash)}`} />
        <StatTile label="Expenses" value={money(by(/^expense$/i))} />
        <StatTile label="Other income" value={money(by(/^income$/i))} />
        <StatTile label="Capital in / out" value={`${money(by(/capital in/i), { whole: true })} / ${money(by(/capital out/i), { whole: true })}`} />
      </div>
      <DataTable
        rows={wb.transactions}
        columns={columns}
        rowKey={(t) => `${t.voucherNo}-${t.date}-${t.amount}-${t.description}`}
        filters={['category', 'class']}
        initialSort={{ key: 'date', dir: 'desc' }}
        csvName="cash-book"
        emptyText="No cash book entries yet. Expenses and other income entered on the Transactions sheet appear here."
      />
    </>
  );
}
