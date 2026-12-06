import { ArrowLeft, Phone, Printer, UserPlus } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Customer } from '../../../shared/types.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, EmptyState, Facts, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, dash, date, money } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';
import { applicationColumns } from './Applications.tsx';
import { collateralColumns } from './Collateral.tsx';
import { loanColumns } from './Loans.tsx';

const columns: Column<Customer>[] = [
  { key: 'id', header: 'ID', value: (c) => c.id },
  { key: 'name', header: 'Name', value: (c) => c.name, render: (c) => <b>{c.name}</b>, minWidth: 160 },
  { key: 'mobile', header: 'Mobile', value: (c) => c.mobile },
  { key: 'town', header: 'Town', value: (c) => c.town },
  { key: 'type', header: 'Type', value: (c) => c.type },
  { key: 'sector', header: 'Sector', value: (c) => c.sector },
  { key: 'loans', header: 'Loans', value: (c) => c.loansTaken, kind: 'count' },
  { key: 'borrowed', header: 'Borrowed', value: (c) => c.totalBorrowed, kind: 'money', sum: true },
  { key: 'balance', header: 'Outstanding', value: (c) => c.outstandingBalance, kind: 'money', sum: true },
  { key: 'arrears', header: 'Arrears', value: (c) => c.arrears, kind: 'money', sum: true },
  { key: 'kyc', header: 'KYC', value: (c) => c.kycVerified, render: (c) => <StatusBadge status={c.kycVerified || 'No'} /> },
  { key: 'status', header: 'Status', value: (c) => c.status, render: (c) => <StatusBadge status={c.status} /> },
  { key: 'check', header: 'Record check', value: (c) => c.recordCheck, render: (c) => <StatusBadge status={c.recordCheck} /> },
];

export default function CustomersPage() {
  const { wb } = useAdmin();
  const navigate = useNavigate();
  const capacity = 300;
  return (
    <>
      <PageHeader
        title="Customers"
        subtitle={`${count(wb.customers.length)} borrowers registered in the workbook · register capacity ${capacity}`}
        actions={(
          <Link to="/admin/requests?add=1" className="btn btn-primary btn-sm" title="New clients are added as loan requests, approved there, then registered in the workbook.">
            <UserPlus size={15} aria-hidden /> Add client
          </Link>
        )}
      />
      <DataTable
        rows={wb.customers}
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={(c) => navigate(`/admin/customers/${c.id}`)}
        filters={['status', 'town', 'sector']}
        csvName="customers"
        searchPlaceholder="Search name, NRC, phone…"
        emptyText="No customers yet. Register borrowers on the Customers sheet."
      />
    </>
  );
}

interface StatementRow { date: string | null; text: string; ref: string; charge: number | null; credit: number | null; excess: number | null; balance: number }

export function CustomerDetail() {
  const { id } = useParams();
  const { wb } = useAdmin();
  const navigate = useNavigate();
  const c = wb.customers.find((x) => x.id === id);
  if (!c) return <EmptyState title="Customer not found" text={<Link to="/admin/customers">Back to customers</Link>} />;

  const loans = wb.loans.filter((l) => l.customerId === c.id);
  const apps = wb.applications.filter((a) => a.customerId === c.id);
  const appIds = new Set(apps.map((a) => a.id));
  const items = wb.collateral.filter((k) => appIds.has(k.applicationId));
  const loanIds = new Set(loans.map((l) => l.id));

  // Account activity like the workbook's Statement sheet: loan charges, then receipts in date order.
  const events: Omit<StatementRow, 'balance'>[] = [
    ...loans.map((l) => ({ date: l.disbursementDate, text: `${l.id} disbursed (principal + interest)`, ref: l.reference, charge: l.totalRepayable, credit: null, excess: null })),
    ...wb.repayments.filter((r) => loanIds.has(r.loanId)).map((r) => ({
      date: r.date, text: `${r.entryType} · ${r.loanId}${r.method ? ` · ${r.method}` : ''}`, ref: r.reference || r.receiptNo, charge: null, credit: r.amount - r.excess, excess: r.excess || null,
    })),
  ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.charge ? -1 : 1));
  let running = 0;
  const statement: StatementRow[] = events.map((e) => {
    running += (e.charge ?? 0) - (e.credit ?? 0);
    return { ...e, balance: running };
  });

  return (
    <div className="printable">
      <PageHeader
        title={c.name}
        badge={<StatusBadge status={c.status} />}
        subtitle={<>{c.id} · {c.type} · registered {date(c.registrationDate)}</>}
        actions={(
          <>
            <Link to="/admin/customers" className="btn btn-ghost btn-sm no-print"><ArrowLeft size={15} /> Customers</Link>
            {c.mobile && <a href={`tel:${c.mobile}`} className="btn btn-ghost btn-sm no-print"><Phone size={15} /> Call</a>}
            <button type="button" className="btn btn-primary btn-sm no-print" onClick={() => window.print()}><Printer size={15} /> Print statement</button>
          </>
        )}
      />
      <div className="print-only print-head">
        <img src="/brand/logo.png" alt="CreditFlow" />
        <div>
          <b>{wb.settings.businessName}</b>
          <p>{wb.settings.address}{wb.settings.phone ? `, ${wb.settings.phone}` : ''}</p>
          <p>Customer statement · {date(wb.settings.reportDate)}</p>
        </div>
      </div>

      <div className="kpi-grid">
        <StatTile label="Loans taken" value={count(c.loansTaken)} />
        <StatTile label="Total borrowed" value={money(c.totalBorrowed)} />
        <StatTile label="Outstanding balance" value={money(c.outstandingBalance)} />
        <StatTile label="Arrears" value={money(c.arrears)} tone={c.arrears > 0 ? 'bad' : undefined} />
      </div>

      <div className="grid-2col">
        <Card title="Profile">
          <Facts items={[
            ['ID', `${c.idType} ${c.idNumber}`],
            ['Mobile', c.mobile && <a href={`tel:${c.mobile}`}>{c.mobile}</a>],
            ['Alternative phone', c.altPhone],
            ['Gender', c.gender],
            ['Date of birth', c.dateOfBirth && date(c.dateOfBirth)],
            ['Address', [c.address, c.town].filter(Boolean).join(', ')],
            ['Occupation', c.occupation],
            ['Sector', c.sector],
            ['Monthly income', c.monthlyIncome !== null ? money(c.monthlyIncome) : ''],
            ['Next of kin', [c.nextOfKin, c.nextOfKinPhone].filter(Boolean).join(' · ')],
          ]} />
        </Card>
        <Card title="Compliance">
          <Facts cols={1} items={[
            ['KYC verified', <StatusBadge status={c.kycVerified || 'No'} />],
            ['Data consent signed', <StatusBadge status={c.dataConsent || 'No'} />],
            ['Record check', <StatusBadge status={c.recordCheck} />],
            ['Status', <StatusBadge status={c.status} />],
          ]} />
        </Card>
      </div>

      <Card title="Account activity" pad={false}>
        {statement.length === 0 ? <p className="panel-body muted">No loans yet.</p> : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Description</th><th>Reference</th><th className="right">Charges</th><th className="right">Credits</th><th className="right">Excess</th><th className="right">Balance</th></tr></thead>
              <tbody>
                {statement.map((s, i) => (
                  <tr key={i}>
                    <td>{date(s.date)}</td><td>{s.text}</td><td>{dash(s.ref)}</td>
                    <td className="right num">{s.charge !== null ? money(s.charge) : ''}</td>
                    <td className="right num">{s.credit !== null ? money(s.credit) : ''}</td>
                    <td className="right num">{s.excess !== null ? money(s.excess) : ''}</td>
                    <td className="right num"><b>{money(s.balance)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <h2 className="section-title">Loans</h2>
      <DataTable compact rows={loans} columns={loanColumns.filter((k) => k.key !== 'customer')} rowKey={(l) => l.id} onRowClick={(l) => navigate(`/admin/loans/${l.id}`)} emptyText="No loans." />
      <h2 className="section-title">Applications</h2>
      <DataTable compact rows={apps} columns={applicationColumns(wb).filter((k) => k.key !== 'customer')} rowKey={(a) => a.id} onRowClick={(a) => navigate(`/admin/applications/${a.id}`)} emptyText="No applications." />
      <h2 className="section-title">Collateral</h2>
      <DataTable compact rows={items} columns={collateralColumns.filter((k) => k.key !== 'customer')} rowKey={(k) => k.id} emptyText="No collateral registered." />
    </div>
  );
}
