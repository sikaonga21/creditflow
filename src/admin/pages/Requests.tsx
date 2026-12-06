import { CalendarClock, Check, ClipboardCopy, Download, FileText, Inbox, Phone, UserPlus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { DOCUMENTS, dayParts, meetingLabel } from '../../../shared/application.ts';
import { statusChoices, type LoanRequest, type LoanRequestStatus, type StoredFile } from '../../../shared/types.ts';
import { quote } from '../../../shared/pricing.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Drawer, EmptyState, Facts, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, dateTime, money, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';
import AddClient from '../requests/AddClient.tsx';
import Decision from '../requests/Decision.tsx';

const columns: Column<LoanRequest>[] = [
  { key: 'id', header: 'Ref', value: (r) => r.id },
  { key: 'submitted', header: 'Received', value: (r) => r.submittedAt, render: (r) => dateTime(r.submittedAt) },
  { key: 'name', header: 'Name', value: (r) => r.fullName, render: (r) => <b>{r.fullName}</b>, minWidth: 150 },
  { key: 'source', header: 'From', value: (r) => r.source },
  { key: 'mobile', header: 'Mobile', value: (r) => r.mobile },
  { key: 'town', header: 'Town', value: (r) => r.town },
  { key: 'product', header: 'Product', value: (r) => r.productCode },
  { key: 'amount', header: 'Amount', value: (r) => r.amount, kind: 'money', sum: true },
  { key: 'collateral', header: 'Security', value: (r) => r.collateralType },
  {
    key: 'meeting', header: 'Valuation visit', value: (r) => (r.meetingDate ? `${r.meetingDate} ${r.meetingTime}` : ''),
    render: (r) => {
      if (!r.meetingDate) return <span className="muted">–</span>;
      const d = dayParts(r.meetingDate);
      return `${d.weekday} ${d.day} ${d.month}, ${r.meetingTime}`;
    },
  },
  { key: 'docs', header: 'Docs', value: (r) => r.files.length, kind: 'count' },
  { key: 'status', header: 'Status', value: (r) => r.status, render: (r) => <StatusBadge status={r.status} /> },
];

const excelDate = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}-${d.toLocaleString('en-GB', { month: 'short' })}-${d.getFullYear()}`;
};

/** Customers sheet input columns B..T, in order. Paste at column B of the next empty row. */
const customerRow = (r: LoanRequest) => {
  const kin = r.nextOfKin[0];
  const work = [r.occupation, r.employer].filter(Boolean).join(', ');
  return [
    excelDate(r.submittedAt), r.customerType, r.fullName, r.idType, r.idNumber, r.mobile, '', r.gender, '', r.address, r.town,
    work, r.sector, r.monthlyIncome ?? '', kin ? `${kin.name} (${kin.relationship})` : '', kin?.mobile ?? '', 'No', 'No', 'Active',
  ].map((v) => String(v).replace(/[\t\r\n]+/g, ' ')).join('\t');
};

const fileUrl = (r: LoanRequest, f: StoredFile, download = false) =>
  `/api/admin/loan-requests/${encodeURIComponent(r.id)}/files/${f.id}${download ? '?download=1' : ''}`;

function Documents({ r }: { r: LoanRequest }) {
  if (r.files.length === 0) return <p className="muted">No documents were uploaded with this request.</p>;
  return (
    <div className="doc-groups">
      {DOCUMENTS.map((d) => {
        const files = r.files.filter((f) => f.kind === d.kind);
        return (
          <div key={d.kind} className="doc-group-admin">
            <p className="doc-kind">{d.label} <span className="muted">({files.length})</span></p>
            {files.length === 0 ? <p className="muted">None</p> : (
              <ul className="doc-tiles">
                {files.map((f) => (
                  <li key={f.id}>
                    <a href={fileUrl(r, f)} target="_blank" rel="noopener" className="doc-tile" title={`Open ${f.name}`}>
                      {f.type.startsWith('image/')
                        ? <img src={fileUrl(r, f)} alt={`${d.label}: ${f.name}`} loading="lazy" />
                        : <span className="doc-pdf"><FileText size={26} aria-hidden /><b>PDF</b></span>}
                    </a>
                    <div className="doc-meta">
                      <span title={f.name}>{f.name}</span>
                      <a href={fileUrl(r, f, true)} className="doc-dl" aria-label={`Download ${f.name}`}><Download size={14} aria-hidden /></a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Applications sheet input columns E..H (product, amount, purpose, frequency), as approved if it was. */
const applicationRow = (r: LoanRequest) => {
  const a = r.decision?.agreement;
  return [a?.productCode ?? r.productCode, a?.principal ?? r.amount, r.purpose, a?.frequency ?? r.frequency].join('\t');
};

function CopyButton({ label, text }: { label: string; text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        window.setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <Check size={15} aria-hidden /> : <ClipboardCopy size={15} aria-hidden />} {done ? 'Copied' : label}
    </button>
  );
}

function RequestDrawer({ r, onClose }: { r: LoanRequest; onClose: () => void }) {
  const { wb, saveRequest } = useAdmin();
  const [status, setStatus] = useState<LoanRequestStatus>(r.status);
  const [note, setNote] = useState(r.staffNote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setStatus(r.status); setNote(r.staffNote); }, [r]);

  const product = wb.settings.products.find((p) => p.code === r.productCode);
  const q = product ? quote(r.amount, product, r.frequency, wb.settings.processingFeeRate) : null;
  const rule = wb.settings.collateralRules.find((c) => c.type === r.collateralType);
  const supports = rule && r.collateralValue ? r.collateralValue * (1 - rule.haircut) * rule.maxLtv : null;
  const existing = wb.customers.find((c) => c.idNumber.replace(/\W/g, '') === r.idNumber.replace(/\W/g, '') || c.mobile === r.mobile);
  const dirty = status !== r.status || note !== r.staffNote;
  const choices = statusChoices(r.decision);

  async function save() {
    setSaving(true);
    setError('');
    try { await saveRequest(r.id, { status, staffNote: note }); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); } finally { setSaving(false); }
  }

  return (
    <Drawer
      title={`${r.id} · ${r.fullName}`}
      subtitle={r.source === 'Office' ? `Added at the office by ${r.addedBy || 'staff'}, ${dateTime(r.submittedAt)}` : `Sent from the website, ${dateTime(r.submittedAt)}`}
      onClose={onClose}
      footer={(
        <>
          {error && <p className="notice bad">{error}</p>}
          <div className="drawer-actions">
            <a className="btn btn-ghost btn-sm" href={`tel:${r.mobile}`}><Phone size={15} aria-hidden /> Call {r.mobile}</a>
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </>
      )}
    >
      {r.meetingDate && (
        <p className="notice info"><CalendarClock size={16} aria-hidden /> Valuation visit requested for <b>{meetingLabel(r.meetingDate, r.meetingTime)}</b>. Call to confirm.</p>
      )}
      {existing && (
        <p className="notice warn">Matches existing customer {existing.id} ({existing.name}) by ID number or phone. Use that Customer ID instead of registering again.</p>
      )}
      <Decision r={r} />
      <div className="drawer-section">
        {choices.length > 1 && (
          <label className="field">
            <span>Status</span>
            <select className="select" value={status} onChange={(e) => setStatus(e.target.value as LoanRequestStatus)}>
              {choices.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span>Staff note</span>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Called, valuation booked for Monday 10:00" />
        </label>
      </div>

      <h3 className="drawer-h">Applicant</h3>
      <Facts items={[
        ['Applying as', r.customerType], ['ID', `${r.idType} ${r.idNumber}`], ['Mobile', <a href={`tel:${r.mobile}`}>{r.mobile}</a>],
        ['Email', r.email && <a href={`mailto:${r.email}`}>{r.email}</a>], ['Gender', r.gender], ['Town', r.town], ['Address', r.address],
        ['Occupation', r.occupation], ['Employer', r.employer], ['Sector', r.sector], ['Monthly income', r.monthlyIncome !== null ? money(r.monthlyIncome) : ''],
        ['Consent given', r.consent ? (r.source === 'Office' ? 'Yes, recorded by staff' : 'Yes, on the website form') : 'No'],
      ]} />

      <h3 className="drawer-h">Next of kin</h3>
      {r.nextOfKin.length ? (
        <Facts items={r.nextOfKin.map((k, i): [string, ReactNode] => [
          `Next of kin ${i + 1}${k.relationship ? ` (${k.relationship})` : ''}`,
          <>{k.name} · <a href={`tel:${k.mobile}`}>{k.mobile}</a></>,
        ])} />
      ) : <p className="muted">Not given.</p>}

      <h3 className="drawer-h">Documents</h3>
      <Documents r={r} />

      <h3 className="drawer-h">Loan requested</h3>
      <Facts items={[
        ['Amount', money(r.amount)], ['Product', product ? `${product.name} (${r.productCode}), ${pct(product.rate, 0)} flat` : r.productCode],
        ['Repayment', r.frequency], ['Purpose', r.purpose],
        ['Total repayable', q ? money(q.totalRepayable) : ''], ['Instalments', q ? `${q.instalments} × ${money(q.instalmentAmount)}` : ''],
      ]} />

      <h3 className="drawer-h">Security offered</h3>
      <Facts items={[
        ['Type', r.collateralType], ['Estimated value', r.collateralValue !== null ? money(r.collateralValue) : ''],
        ['Description', r.collateralDescription],
        ['Would support (before valuation)', supports !== null ? <span className={supports < r.amount ? 'bad-text' : 'good-text'}>{money(supports)}{supports < r.amount ? ' (below the amount asked)' : ''}</span> : ''],
      ]} />

      {r.decision?.outcome !== 'Rejected' && (
        <>
          <h3 className="drawer-h">Register in Excel</h3>
          <ol className="steps-list">
            <li>Customers sheet: click column <b>B</b> of the next empty row, then paste. KYC and consent are set to No until you check the ID and the signed form.</li>
            <li>Applications sheet: type the date and the new Customer ID in <b>B–C</b>, click column <b>E</b> and paste, then choose the loan officer in <b>I</b>.{r.decision ? ' The row has the approved amount and terms.' : ''}</li>
            <li>Set this request's status to <b>Registered in Excel</b>.</li>
          </ol>
          <div className="copy-row">
            <CopyButton label="Copy customer row" text={customerRow(r)} />
            <CopyButton label="Copy application row" text={applicationRow(r)} />
          </div>
        </>
      )}
    </Drawer>
  );
}

export default function RequestsPage() {
  const { requests } = useAdmin();
  const [params, setParams] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(null);
  const adding = params.has('add');
  const setAdding = (on: boolean) => setParams((p) => { if (on) p.set('add', '1'); else p.delete('add'); return p; }, { replace: true });
  const open = requests.find((r) => r.id === openId) ?? null;
  const by = (s: LoanRequestStatus) => requests.filter((r) => r.status === s).length;

  return (
    <>
      <PageHeader
        title="Loan requests"
        subtitle="Applications from the website and clients added at the office. Approve or reject each one; an approved loan gets its agreement as a PDF."
        actions={<button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}><UserPlus size={15} aria-hidden /> Add client</button>}
      />
      <div className="kpi-grid">
        <StatTile label="New" value={count(by('New'))} tone={by('New') ? 'warn' : undefined} />
        <StatTile label="Contacted" value={count(by('Contacted'))} />
        <StatTile label="Approved" value={count(by('Approved'))} hint={by('Registered in Excel') ? `${count(by('Registered in Excel'))} registered in Excel` : undefined} tone={by('Approved') ? 'good' : undefined} />
        <StatTile label="Rejected" value={count(by('Rejected'))} hint={by('Not proceeding') ? `${count(by('Not proceeding'))} not proceeding` : undefined} />
      </div>
      {requests.length === 0 ? (
        <EmptyState icon={<Inbox size={28} />} title="No requests yet" text="Applications sent from the website's Apply form, and clients you add here, will appear here." />
      ) : (
        <DataTable
          rows={requests}
          columns={columns}
          rowKey={(r) => r.id}
          onRowClick={(r) => setOpenId(r.id)}
          selectedKey={openId}
          filters={['status', 'source', 'product']}
          initialSort={{ key: 'submitted', dir: 'desc' }}
          csvName="website-requests"
        />
      )}
      {open && !adding && <RequestDrawer r={open} onClose={() => setOpenId(null)} />}
      {adding && <AddClient onClose={() => setAdding(false)} onAdded={(r) => { setAdding(false); setOpenId(r.id); }} />}
    </>
  );
}
