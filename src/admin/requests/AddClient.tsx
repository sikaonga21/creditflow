// Staff add a client who applies at the office or on the phone. Same details as the website's
// Apply form; no valuation visit is booked and documents are optional (staff see the originals).
import { FileText, Upload, UserPlus, X } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ACCEPT_ATTR, DOCUMENTS, KIN_RELATIONSHIPS, MAX_FILE_BYTES, MAX_TOTAL_BYTES, type DocumentKind } from '../../../shared/application.ts';
import { currentProducts, quote } from '../../../shared/pricing.ts';
import type { LoanRequest, LoanRequestInput, NextOfKin } from '../../../shared/types.ts';
import { Drawer } from '../../components/ui.tsx';
import { api, ApiError, upload } from '../../lib/api.ts';
import { uploadDocuments } from '../../lib/directUpload.ts';
import { money, pct } from '../../lib/format.ts';
import { shrinkImage } from '../../lib/images.ts';
import { useAdmin } from '../data.tsx';

type Form = Omit<LoanRequestInput, 'monthlyIncome' | 'amount' | 'collateralValue'> & {
  monthlyIncome: string;
  amount: string;
  collateralValue: string;
};
type Picks = Record<DocumentKind, File[]>;

const PHOTO_OR_PDF = /^(image\/(jpeg|png|webp)|application\/pdf)$/;
const emptyKin = (): NextOfKin => ({ name: '', relationship: '', mobile: '' });

export default function AddClient({ onClose, onAdded }: { onClose: () => void; onAdded: (r: LoanRequest) => void }) {
  const { wb, canUpload, putRequest, flash } = useAdmin();
  const genders = wb.lists.genders.filter((g) => g !== 'N/A');
  const [form, setForm] = useState<Form>(() => ({
    customerType: wb.lists.customerTypes[0] ?? 'Individual',
    fullName: '', idType: wb.lists.idTypes[0] ?? 'NRC', idNumber: '', mobile: '', email: '', gender: '',
    town: 'Lusaka', address: '', occupation: '', employer: '', sector: '', monthlyIncome: '',
    nextOfKin: [emptyKin(), emptyKin()],
    productCode: currentProducts(wb.settings.products)[0]?.code ?? '', amount: '', frequency: wb.lists.frequencies[0] ?? '', purpose: '',
    collateralType: wb.settings.collateralRules[0]?.type ?? '', collateralDescription: '', collateralValue: '',
    meetingDate: '', meetingTime: '', consent: false,
  }));
  const [picks, setPicks] = useState<Picks>({ id: [], statement: [], collateral: [], residence: [] });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const clear = (k: string) => { if (errors[k]) setErrors(({ [k]: _, ...rest }) => rest); };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => ({ ...f, [k]: v })); clear(k as string); };
  const setKin = (i: number, k: keyof NextOfKin, v: string) => {
    setForm((f) => ({ ...f, nextOfKin: f.nextOfKin.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
    clear(`kin${i}.${k}`);
  };

  async function addFiles(kind: DocumentKind, list: FileList | null) {
    const rule = DOCUMENTS.find((d) => d.kind === kind);
    if (!rule || !list?.length) return;
    let problem = '';
    const added: File[] = [];
    for (const raw of [...list].slice(0, Math.max(0, rule.maxFiles - picks[kind].length))) {
      if (!PHOTO_OR_PDF.test(raw.type)) { problem = `${raw.name} is not a photo (JPG, PNG, WEBP) or a PDF.`; continue; }
      const file = await shrinkImage(raw);
      if (file.size > MAX_FILE_BYTES) { problem = `${raw.name} is larger than 8 MB.`; continue; }
      added.push(file);
    }
    if (list.length > rule.maxFiles - picks[kind].length) problem ||= `Up to ${rule.maxFiles} files here.`;
    setPicks((p) => ({ ...p, [kind]: [...p[kind], ...added] }));
    setErrors(({ [`files.${kind}`]: _, ...rest }) => (problem ? { ...rest, [`files.${kind}`]: problem } : rest));
  }

  const product = currentProducts(wb.settings.products).find((p) => p.code === form.productCode);
  const amount = Number(form.amount) || 0;
  const q = product && amount > 0 ? quote(amount, product, form.frequency, wb.settings.processingFeeRate) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setFailure('');
    const body: LoanRequestInput = {
      ...form,
      amount,
      monthlyIncome: form.monthlyIncome ? Number(form.monthlyIncome) : null,
      collateralValue: form.collateralValue ? Number(form.collateralValue) : null,
    };
    const chosen = DOCUMENTS.flatMap((d) => picks[d.kind].map((file) => ({ kind: d.kind, file })));
    if (chosen.reduce((sum, c) => sum + c.file.size, 0) > MAX_TOTAL_BYTES) {
      setFailure('The documents are too large together (over 40 MB). Remove some pages.');
      return;
    }
    setBusy('Checking…');
    try {
      // The details are checked first, so nothing is uploaded for a form with a mistake in it.
      await api('/api/admin/loan-requests/check', { method: 'POST', body });
      let saved: LoanRequest;
      // Where the workbook is uploaded (Vercel), documents also go straight to file storage.
      if (canUpload) {
        setBusy(chosen.length ? 'Sending documents… 0%' : 'Saving…');
        const files = await uploadDocuments(chosen, (p) => setBusy(`Sending documents… ${Math.round(p * 100)}%`));
        setBusy('Saving…');
        saved = await api<LoanRequest>('/api/admin/loan-requests', { method: 'POST', body: { data: body, files } });
      } else {
        const data = new FormData();
        data.append('data', JSON.stringify(body));
        for (const c of chosen) data.append(c.kind, c.file, c.file.name);
        saved = await upload<LoanRequest>('/api/admin/loan-requests', data, (p) => setBusy(`Saving… ${Math.round(p * 100)}%`));
      }
      putRequest(saved);
      flash(`Added ${saved.fullName} as ${saved.id}.`);
      onAdded(saved);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) {
        setErrors(err.fields);
        setFailure('Please check the highlighted fields.');
      } else {
        setFailure(err instanceof Error ? err.message : 'Could not add the client.');
      }
    } finally {
      setBusy(null);
    }
  }

  const field = (key: string, label: string, input: ReactNode, opts: { hint?: string; wide?: boolean } = {}) => (
    <label className={`field${errors[key] ? ' invalid' : ''}${opts.wide ? ' span-2' : ''}`}>
      <span>{label}</span>
      {input}
      {errors[key] ? <span className="error" role="alert">{errors[key]}</span> : opts.hint ? <span className="hint">{opts.hint}</span> : null}
    </label>
  );
  const text = (name: keyof Form, props: Record<string, unknown> = {}) => (
    <input className="input" value={form[name] as string} onChange={(e) => set(name, e.target.value as never)} aria-invalid={Boolean(errors[name])} {...props} />
  );
  const select = (name: keyof Form, options: { value: string; label: string }[] | string[], placeholder?: string) => (
    <select className="select" value={form[name] as string} onChange={(e) => set(name, e.target.value as never)} aria-invalid={Boolean(errors[name])}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
  const isBusiness = form.customerType === 'Business';

  return (
    <Drawer
      wide
      title="Add a client"
      subtitle="For a client applying at the office or on the phone. Saved with the website requests, ready to approve or reject."
      onClose={busy ? () => undefined : onClose}
      footer={(
        <>
          {failure && <p className="notice bad" role="alert">{failure}</p>}
          <div className="drawer-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy !== null}>Cancel</button>
            <button type="submit" form="add-client" className="btn btn-primary btn-sm" disabled={busy !== null}>
              <UserPlus size={15} aria-hidden /> {busy ?? 'Add client'}
            </button>
          </div>
        </>
      )}
    >
      <form id="add-client" className="add-client" onSubmit={submit} noValidate>
        <h3 className="drawer-h">Client</h3>
        <div className="form-grid">
          {field('customerType', 'Client type', select('customerType', wb.lists.customerTypes))}
          {field('fullName', isBusiness ? 'Business name' : 'Full name', text('fullName', { autoFocus: true }))}
          {field('idType', 'ID type', select('idType', wb.lists.idTypes))}
          {field('idNumber', 'ID number', text('idNumber', { placeholder: form.idType === 'NRC' ? '123456/10/1' : '' }))}
          {field('mobile', 'Mobile number', text('mobile', { type: 'tel', placeholder: '097 123 4567' }))}
          {field('email', 'Email (optional)', text('email', { type: 'email' }))}
          {!isBusiness && field('gender', 'Gender (optional)', select('gender', genders, 'Not given'))}
          {field('town', 'Town', text('town'))}
          {field('address', 'Address', text('address'), { wide: true })}
          {field('occupation', isBusiness ? 'Type of business' : 'Occupation', text('occupation'))}
          {!isBusiness && field('employer', 'Works for', text('employer'), { hint: 'Or Self-employed.' })}
          {field('sector', 'Sector', select('sector', wb.lists.sectors, 'Choose…'))}
          {field('monthlyIncome', 'Monthly income (K, optional)', text('monthlyIncome', { type: 'number', inputMode: 'decimal', min: 0 }))}
        </div>

        <h3 className="drawer-h">Next of kin</h3>
        {form.nextOfKin.map((k, i) => (
          <div key={i} className="form-grid kin-row">
            {field(`kin${i}.name`, `Next of kin ${i + 1}`, <input className="input" value={k.name} onChange={(e) => setKin(i, 'name', e.target.value)} placeholder="Full name" />)}
            {field(`kin${i}.relationship`, 'Relationship', (
              <select className="select" value={k.relationship} onChange={(e) => setKin(i, 'relationship', e.target.value)}>
                <option value="">Choose…</option>
                {KIN_RELATIONSHIPS.map((x) => <option key={x}>{x}</option>)}
              </select>
            ))}
            {field(`kin${i}.mobile`, 'Mobile', <input className="input" type="tel" value={k.mobile} onChange={(e) => setKin(i, 'mobile', e.target.value)} />)}
          </div>
        ))}

        <h3 className="drawer-h">Loan asked for</h3>
        <div className="form-grid">
          {field('amount', 'Amount (K)', text('amount', { type: 'number', inputMode: 'decimal', min: 100, step: 50 }))}
          {field('productCode', 'Term', select('productCode', currentProducts(wb.settings.products).map((p) => ({ value: p.code, label: `${p.name}, ${pct(p.rate, 0)} flat` }))))}
          {field('frequency', 'Repayment', select('frequency', wb.lists.frequencies))}
          {field('purpose', 'Purpose (optional)', text('purpose'))}
        </div>
        {q && <p className="muted small">{money(q.totalRepayable)} to repay: {q.instalments} × {money(q.instalmentAmount)}.</p>}

        <h3 className="drawer-h">Security offered</h3>
        <div className="form-grid">
          {field('collateralType', 'Item type', select('collateralType', wb.settings.collateralRules.map((c) => c.type)))}
          {field('collateralValue', 'Estimated value (K, optional)', text('collateralValue', { type: 'number', inputMode: 'decimal', min: 0 }))}
          {field('collateralDescription', 'Describe the item', text('collateralDescription', { placeholder: 'e.g. Samsung TV 55", serial no. …' }), { wide: true })}
        </div>

        <h3 className="drawer-h">Documents (optional)</h3>
        <div className="doc-picks">
          {DOCUMENTS.map((d) => (
            <div key={d.kind} className={`doc-pick${errors[`files.${d.kind}`] ? ' invalid' : ''}`}>
              <div className="doc-pick-head">
                <span>{d.label}</span>
                <label className={`btn btn-ghost btn-sm${picks[d.kind].length >= d.maxFiles ? ' disabled' : ''}`}>
                  <Upload size={14} aria-hidden /> Add
                  <input
                    type="file" className="sr-only" accept={ACCEPT_ATTR} multiple={d.maxFiles > 1}
                    disabled={picks[d.kind].length >= d.maxFiles || busy !== null}
                    onChange={(e) => { void addFiles(d.kind, e.target.files); e.target.value = ''; }}
                  />
                </label>
              </div>
              {picks[d.kind].map((file, i) => (
                <div key={`${file.name}-${i}`} className="doc-pick-file">
                  <FileText size={14} aria-hidden /> <span>{file.name}</span>
                  <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setPicks((p) => ({ ...p, [d.kind]: p[d.kind].filter((_, j) => j !== i) }))}>
                    <X size={14} aria-hidden />
                  </button>
                </div>
              ))}
              {errors[`files.${d.kind}`] && <span className="error" role="alert">{errors[`files.${d.kind}`]}</span>}
            </div>
          ))}
        </div>

        <label className={`check${errors.consent ? ' invalid' : ''}`}>
          <input type="checkbox" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />
          <span>
            The client agrees that CreditFlow may use these details and documents to assess the application and contact them and their next of kin about it.
            {errors.consent && <span className="error" role="alert"> {errors.consent}</span>}
          </span>
        </label>
      </form>
    </Drawer>
  );
}
