// Approve or reject a loan request (once: a decision cannot be changed), and the agreement
// PDF for an approved one.
import { CircleCheck, CircleX, Download, ExternalLink, Share2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { securitySupports } from '../../../shared/agreement.ts';
import { addDays, lusakaToday } from '../../../shared/application.ts';
import { currentProducts, quote } from '../../../shared/pricing.ts';
import { ASSET_HOLDERS, type ApprovalInput, type AssetHolder, type LoanRequest } from '../../../shared/types.ts';
import { api, ApiError } from '../../lib/api.ts';
import { dateTime, money, pct } from '../../lib/format.ts';
import { agreementFileName, agreementPdf } from '../agreementPdf.ts';
import { useAdmin } from '../data.tsx';

type Mode = 'idle' | 'approve' | 'reject';

export default function Decision({ r }: { r: LoanRequest }) {
  const [mode, setMode] = useState<Mode>('idle');
  if (r.decision) return <Decided r={r} />;
  const blocked = r.status === 'Not proceeding' || r.status === 'Registered in Excel';
  return (
    <div className="decision">
      {mode === 'idle' && (
        <>
          <p className="decision-q">
            {blocked ? `Marked "${r.status}". Set the status back to New or Contacted to decide it here.` : 'Decision on this application'}
          </p>
          <div className="decision-btns">
            <button type="button" className="btn btn-good btn-sm" onClick={() => setMode('approve')} disabled={blocked}>
              <CircleCheck size={16} aria-hidden /> Approve…
            </button>
            <button type="button" className="btn btn-bad-outline btn-sm" onClick={() => setMode('reject')} disabled={blocked}>
              <CircleX size={16} aria-hidden /> Reject…
            </button>
          </div>
        </>
      )}
      {mode === 'approve' && <ApproveForm r={r} onCancel={() => setMode('idle')} />}
      {mode === 'reject' && <RejectForm r={r} onCancel={() => setMode('idle')} />}
    </div>
  );
}

function useDecide(r: LoanRequest) {
  const { putRequest, flash } = useAdmin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  async function decide(body: unknown, done: string) {
    setBusy(true);
    setError('');
    setFields({});
    try {
      putRequest(await api<LoanRequest>(`/api/admin/loan-requests/${encodeURIComponent(r.id)}/decision`, { method: 'POST', body }));
      flash(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the decision.');
      if (e instanceof ApiError) setFields(e.fields);
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, decide };
}

function Field({ label, error, hint, children, wide }: { label: string; error?: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field${error ? ' invalid' : ''}${wide ? ' span-2' : ''}`}>
      <span>{label}</span>
      {children}
      {error ? <span className="error" role="alert">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </label>
  );
}

function ApproveForm({ r, onCancel }: { r: LoanRequest; onCancel: () => void }) {
  const { wb } = useAdmin();
  const { busy, error, fields, decide } = useDecide(r);
  const today = lusakaToday();
  const products = currentProducts(wb.settings.products);
  // A request made before a rate change keeps its term, at the rate now on offer.
  const asked = wb.settings.products.find((p) => p.code === r.productCode);
  const startProduct = products.find((p) => p.code === r.productCode) ?? products.find((p) => p.termDays === asked?.termDays) ?? products[0];
  const [f, setF] = useState({
    amount: String(r.amount || ''),
    productCode: startProduct?.code ?? '',
    frequency: r.frequency,
    disbursementDate: today,
    payoutMethod: '',
    collateralType: r.collateralType,
    collateralDescription: r.collateralDescription,
    collateralSerial: '',
    collateralValue: r.collateralValue ? String(r.collateralValue) : '',
    collateralCondition: '',
    collateralAccessories: '',
    heldBy: 'CreditFlow' as AssetHolder,
    storageLocation: '',
    note: '',
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const amount = Number(f.amount) || 0;
  const product = products.find((p) => p.code === f.productCode);
  const q = product && amount > 0 ? quote(amount, product, f.frequency, wb.settings.processingFeeRate) : null;
  const security = Number(f.collateralValue) > 0 ? securitySupports(wb.settings, f.collateralType, Number(f.collateralValue)) : null;
  const over = security !== null && amount > security.maxLoan;

  function submit(e: FormEvent) {
    e.preventDefault();
    const approval: ApprovalInput = {
      ...f, amount, collateralValue: Number(f.collateralValue) || 0, storageLocation: f.heldBy === 'CreditFlow' ? f.storageLocation : '',
    };
    void decide({ outcome: 'Approved', approval }, `Approved ${r.id}. The agreement is ready.`);
  }

  return (
    <form className="decision-form" onSubmit={submit} noValidate>
      <h4>Approve: the loan as it will be given</h4>
      <div className="form-grid">
        <Field label="Amount (K)" error={fields.amount}>
          <input className="input" type="number" inputMode="decimal" min={100} step={50} value={f.amount} onChange={set('amount')} />
        </Field>
        <Field label="Term" error={fields.productCode}>
          <select className="select" value={f.productCode} onChange={set('productCode')}>
            {products.map((p) => <option key={p.code} value={p.code}>{p.name} ({p.termDays} days, {pct(p.rate, 0)})</option>)}
          </select>
        </Field>
        <Field label="Repayment" error={fields.frequency}>
          <select className="select" value={f.frequency} onChange={set('frequency')}>
            {wb.lists.frequencies.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Money paid out on" error={fields.disbursementDate} hint="Due dates count from this day.">
          <input className="input" type="date" min={today} max={addDays(today, 60)} value={f.disbursementDate} onChange={set('disbursementDate')} />
        </Field>
        <Field label="Paid out by (optional)" error={fields.payoutMethod}>
          <select className="select" value={f.payoutMethod} onChange={set('payoutMethod')}>
            <option value="">Not decided yet</option>
            {wb.lists.paymentMethods.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Security type" error={fields.collateralType}>
          <select className="select" value={f.collateralType} onChange={set('collateralType')}>
            {wb.settings.collateralRules.map((c) => <option key={c.type}>{c.type}</option>)}
          </select>
        </Field>
        <Field label="Value found at valuation (K)" error={fields.collateralValue}>
          <input className="input" type="number" inputMode="decimal" min={0} value={f.collateralValue} onChange={set('collateralValue')} />
        </Field>
        <Field label="Condition (optional)" error={fields.collateralCondition}>
          <select className="select" value={f.collateralCondition} onChange={set('collateralCondition')}>
            <option value="">–</option>
            {wb.lists.conditions.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Item held as security (make, model, colour)" error={fields.collateralDescription} wide>
          <input className="input" value={f.collateralDescription} onChange={set('collateralDescription')} />
        </Field>
        <Field label="Serial / IMEI / chassis / registration no. (optional)" error={fields.collateralSerial} wide>
          <input className="input" value={f.collateralSerial} onChange={set('collateralSerial')} placeholder="e.g. engine no., IMEI, plate number" />
        </Field>
        <Field label="Accessories and documents handed over (optional)" error={fields.collateralAccessories} wide>
          <input className="input" value={f.collateralAccessories} onChange={set('collateralAccessories')} placeholder="e.g. charger and box; white book and spare key" />
        </Field>
        <Field label="Item kept by" error={fields.heldBy}>
          <select className="select" value={f.heldBy} onChange={set('heldBy')}>
            {ASSET_HOLDERS.map((x) => <option key={x} value={x}>{x === 'Borrower' ? 'The borrower' : x}</option>)}
          </select>
        </Field>
        {f.heldBy === 'CreditFlow' && (
          <Field label="Storage place (optional)" error={fields.storageLocation}>
            <input className="input" value={f.storageLocation} onChange={set('storageLocation')} placeholder="e.g. safe 2, tag 014" />
          </Field>
        )}
      </div>

      {q && product && (
        <dl className="terms-preview">
          <div><dt>Total to repay</dt><dd>{money(q.totalRepayable)}</dd></div>
          <div><dt>Payments</dt><dd>{q.instalments} × {money(q.instalmentAmount)}</dd></div>
          <div><dt>Client receives</dt><dd>{money(q.cashReceived)}</dd></div>
          <div><dt>Security supports</dt><dd className={over ? 'bad-text' : undefined}>{security ? money(security.maxLoan) : '–'}</dd></div>
        </dl>
      )}
      {over && <p className="notice warn">This is more than the security supports ({money(security.maxLoan)}). Lower the amount, or give the reason below.</p>}

      <Field label={over ? 'Reason for lending more than the security supports' : 'Note (optional, staff only)'} error={fields.note} wide>
        <textarea className="textarea" rows={2} value={f.note} onChange={set('note')} />
      </Field>

      {error && <p className="notice bad" role="alert">{error}</p>}
      <p className="muted small">This is final: once approved, the terms and the decision cannot be changed. The agreement is made from them.</p>
      <div className="decision-btns">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-good btn-sm" disabled={busy}>
          <CircleCheck size={16} aria-hidden /> {busy ? 'Approving…' : `Approve ${amount ? money(amount) : ''} and make the agreement`}
        </button>
      </div>
    </form>
  );
}

function RejectForm({ r, onCancel }: { r: LoanRequest; onCancel: () => void }) {
  const { busy, error, fields, decide } = useDecide(r);
  const [reason, setReason] = useState('');
  return (
    <form
      className="decision-form"
      noValidate
      onSubmit={(e) => { e.preventDefault(); void decide({ outcome: 'Rejected', reason }, `Rejected ${r.id}.`); }}
    >
      <h4>Reject this application</h4>
      <Field label="Reason" error={fields.reason} hint="Kept on record, so anyone can tell the client why.">
        <textarea className="textarea" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. The item is worth too little for this amount" autoFocus />
      </Field>
      {error && !fields.reason && <p className="notice bad" role="alert">{error}</p>}
      <p className="muted small">This is final: a rejected application cannot be approved later. The client can apply again.</p>
      <div className="decision-btns">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={busy}>Cancel</button>
        <button type="submit" className="btn btn-bad btn-sm" disabled={busy}><CircleX size={16} aria-hidden /> {busy ? 'Rejecting…' : 'Reject application'}</button>
      </div>
    </form>
  );
}

function Decided({ r }: { r: LoanRequest }) {
  const d = r.decision!;
  if (d.outcome === 'Rejected') {
    return (
      <div className="notice bad decided">
        <CircleX size={18} aria-hidden />
        <div>
          <p><b>Rejected</b> by {d.by} on {dateTime(d.at)}</p>
          <p>{d.reason}</p>
        </div>
      </div>
    );
  }
  const a = d.agreement!;
  return (
    <div className="notice good decided">
      <CircleCheck size={18} aria-hidden />
      <div>
        <p><b>Approved</b> by {d.by} on {dateTime(d.at)}</p>
        <p>
          Agreement <b>{a.number}</b>: {money(a.principal)} for {a.termDays} days, {money(a.totalRepayable)} to repay
          in {a.instalments} {a.instalments === 1 ? 'payment' : 'payments'}, first due {a.schedule[0] ? new Date(`${a.schedule[0].dueDate}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '–'}.
        </p>
        {d.reason && <p className="muted">Note: {d.reason}</p>}
        <AgreementButtons r={r} />
      </div>
    </div>
  );
}

/** Open, download or share (e.g. on WhatsApp from a phone) the agreement PDF. */
export function AgreementButtons({ r }: { r: LoanRequest }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const name = agreementFileName(r);
  const canShare = typeof navigator.canShare === 'function'
    && navigator.canShare({ files: [new File([''], name, { type: 'application/pdf' })] });

  async function run(kind: 'open' | 'download' | 'share') {
    setBusy(kind);
    setError('');
    // Open the tab now, while the click still counts, and fill it once the PDF is ready.
    const tab = kind === 'open' ? window.open('', '_blank') : null;
    try {
      const pdf = await agreementPdf(r);
      if (kind === 'share') {
        await navigator.share({ files: [new File([pdf], name, { type: 'application/pdf' })], title: name });
        return;
      }
      const url = URL.createObjectURL(pdf);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (tab) { tab.location.href = url; return; }
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
    } catch (e) {
      tab?.close();
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Could not make the PDF.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="agreement-btns">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void run('open')} disabled={busy !== null}>
          <ExternalLink size={15} aria-hidden /> {busy === 'open' ? 'Making…' : 'Open agreement'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void run('download')} disabled={busy !== null}>
          <Download size={15} aria-hidden /> {busy === 'download' ? 'Making…' : 'Download PDF'}
        </button>
        {canShare && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void run('share')} disabled={busy !== null}>
            <Share2 size={15} aria-hidden /> {busy === 'share' ? 'Making…' : 'Share'}
          </button>
        )}
      </div>
      {error && <p className="bad-text small" role="alert">{error}</p>}
    </>
  );
}
