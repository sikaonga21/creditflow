import {
  CalendarClock, CircleCheck, CircleCheckBig, FileText, ListChecks, LockKeyhole, Paperclip, Phone, Send, Upload, X,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  ACCEPT_ATTR, DOCUMENTS, KIN_RELATIONSHIPS, MAX_FILE_BYTES, MAX_TOTAL_BYTES, dayParts, meetingDays, meetingLabel, meetingSlots,
  type DocumentKind,
} from '../../../shared/application.ts';
import type { LoanRequestInput, NextOfKin, PublicInfo } from '../../../shared/types.ts';
import { quote } from '../../../shared/pricing.ts';
import { api, ApiError, upload } from '../../lib/api.ts';
import { uploadDocuments } from '../../lib/directUpload.ts';
import { money, pct } from '../../lib/format.ts';
import { shrinkImage } from '../../lib/images.ts';
import { OFFICES, PHONES } from '../contact.ts';
import PageHero from '../PageHero.tsx';
import { usePublicInfo } from '../PublicLayout.tsx';
import { defaultSelection, readSelection, withDefaults, type Selection } from '../selection.ts';

type Form = Omit<LoanRequestInput, 'monthlyIncome' | 'amount' | 'collateralValue'> & {
  monthlyIncome: string;
  amount: string;
  collateralValue: string;
};

interface Picked { key: string; file: File; preview: string | null }
type Picks = Record<DocumentKind, Picked[]>;
const noPicks = (): Picks => ({ id: [], statement: [], collateral: [], residence: [] });
const PHOTO_OR_PDF = /^(image\/(jpeg|png|webp)|application\/pdf)$/;

const emptyKin = (): NextOfKin => ({ name: '', relationship: '', mobile: '' });

const blank = (s: Selection, info: PublicInfo | null): Form => ({
  customerType: info?.customerTypes[0] ?? 'Individual',
  fullName: '', idType: info?.idTypes[0] ?? 'NRC', idNumber: '', mobile: '', email: '', gender: '',
  town: 'Lusaka', address: '', occupation: '', employer: '', sector: '', monthlyIncome: '',
  nextOfKin: [emptyKin(), emptyKin()],
  productCode: s.productCode, amount: String(s.amount || ''), frequency: s.frequency, purpose: '',
  collateralType: s.collateralType ?? info?.collateralRules[0]?.type ?? '', collateralDescription: '',
  collateralValue: s.collateralValue ? String(s.collateralValue) : '',
  meetingDate: '', meetingTime: '', consent: false,
});

const CHECK_FIELDS = 'Please check the highlighted fields.';

/** What to call the ID document in the upload list. */
const ID_DOC: Record<string, string> = {
  NRC: 'NRC', Passport: 'passport', 'Driving Licence': 'driving licence', 'Company Reg No': 'company registration certificate',
};

const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const shortMeeting = (date: string, time: string) => {
  if (!date) return '';
  const p = dayParts(date);
  return `${p.weekday} ${p.day} ${p.month}${time ? `, ${time}` : ''}`;
};

export default function ApplyPage() {
  const state = usePublicInfo();
  const info = state.status === 'ready' ? state.info : null;
  // Figures picked on the Calculator or Loans page arrive in the URL.
  const [params] = useSearchParams();
  const [form, setForm] = useState<Form>(() => blank(withDefaults(readSelection(params), info), info));
  const [picks, setPicks] = useState<Picks>(noPicks);
  const [preparing, setPreparing] = useState<DocumentKind | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [phase, setPhase] = useState<'idle' | 'checking' | 'uploading'>('idle');
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState('');
  const [showErrors, setShowErrors] = useState(0);
  const [done, setDone] = useState<{ reference: string; name: string; mobile: string; meeting: string } | null>(null);
  const days = useMemo(() => meetingDays(), []);
  const ids = { day: useId(), time: useId() };

  // When the page is opened directly, the workbook lists arrive after the first render.
  useEffect(() => {
    if (!info) return;
    const d = defaultSelection(info);
    setForm((f) => ({
      ...f,
      customerType: info.customerTypes.includes(f.customerType) ? f.customerType : info.customerTypes[0] ?? f.customerType,
      idType: info.idTypes.includes(f.idType) ? f.idType : info.idTypes[0] ?? f.idType,
      productCode: info.products.some((p) => p.code === f.productCode) ? f.productCode : d.productCode,
      frequency: info.frequencies.includes(f.frequency) ? f.frequency : d.frequency,
      collateralType: info.collateralRules.some((r) => r.type === f.collateralType) ? f.collateralType : info.collateralRules[0]?.type ?? '',
    }));
  }, [info]);

  // Free the photo previews when leaving the page.
  const picksRef = useRef(picks);
  useEffect(() => { picksRef.current = picks; }, [picks]);
  useEffect(() => () => {
    for (const p of Object.values(picksRef.current).flat()) if (p.preview) URL.revokeObjectURL(p.preview);
  }, []);

  // Once every highlighted problem is fixed, drop the "please check" message.
  useEffect(() => {
    if (Object.keys(errors).length === 0) setFailure((f) => (f === CHECK_FIELDS ? '' : f));
  }, [errors]);

  // After a failed check, take the visitor to the first problem.
  useEffect(() => {
    if (!showErrors) return;
    const el = document.querySelector<HTMLElement>('.apply-main .invalid :is(input, select, textarea)');
    el?.focus({ preventScroll: true });
    el?.closest('.invalid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [showErrors]);

  const clearError = (k: string) => {
    if (errors[k]) setErrors(({ [k]: _, ...rest }) => rest);
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    clearError(k as string);
  };
  const setKin = (i: number, k: keyof NextOfKin, v: string) => {
    setForm((f) => ({ ...f, nextOfKin: f.nextOfKin.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
    clearError(`kin${i}.${k}`);
  };
  const pickDay = (d: string) => {
    setForm((f) => ({ ...f, meetingDate: d, meetingTime: meetingSlots(d).includes(f.meetingTime) ? f.meetingTime : '' }));
    clearError('meetingDate');
  };

  async function addFiles(kind: DocumentKind, list: FileList | null) {
    const rule = DOCUMENTS.find((d) => d.kind === kind);
    if (!rule || !list?.length) return;
    const chosen = [...list];
    const room = rule.maxFiles - picks[kind].length;
    let problem = chosen.length > room ? `You can add up to ${rule.maxFiles} files here.` : '';
    const added: Picked[] = [];
    setPreparing(kind);
    for (const raw of chosen.slice(0, Math.max(0, room))) {
      if (!PHOTO_OR_PDF.test(raw.type)) { problem = `${raw.name} is not a photo (JPG, PNG, WEBP) or a PDF.`; continue; }
      const file = await shrinkImage(raw);
      if (file.size > MAX_FILE_BYTES) { problem = `${raw.name} is larger than 8 MB. Please send a smaller copy.`; continue; }
      added.push({ key: crypto.randomUUID(), file, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null });
    }
    setPreparing(null);
    setPicks((p) => ({ ...p, [kind]: [...p[kind], ...added] }));
    setErrors(({ [`files.${kind}`]: _, ...rest }) => (problem ? { ...rest, [`files.${kind}`]: problem } : rest));
  }

  function removeFile(kind: DocumentKind, key: string) {
    const gone = picks[kind].find((p) => p.key === key);
    if (gone?.preview) URL.revokeObjectURL(gone.preview);
    setPicks((p) => ({ ...p, [kind]: p[kind].filter((x) => x.key !== key) }));
  }

  const product = info?.products.find((p) => p.code === form.productCode);
  const amount = Number(form.amount) || 0;
  const q = product && info ? quote(amount, product, form.frequency, info.processingFeeRate) : null;
  const docsAdded = DOCUMENTS.filter((d) => picks[d.kind].length > 0).length;

  function showProblems(fields: Record<string, string>) {
    setErrors(fields);
    setFailure(CHECK_FIELDS);
    setShowErrors((n) => n + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (phase !== 'idle' || preparing) return;
    setFailure('');
    const body: LoanRequestInput = {
      ...form,
      amount,
      monthlyIncome: form.monthlyIncome ? Number(form.monthlyIncome) : null,
      collateralValue: form.collateralValue ? Number(form.collateralValue) : null,
    };
    const fileErrors: Record<string, string> = {};
    for (const d of DOCUMENTS) if (!picks[d.kind].length) fileErrors[`files.${d.kind}`] = d.missing;
    const total = Object.values(picks).flat().reduce((sum, p) => sum + p.file.size, 0);

    setPhase('checking');
    try {
      // Check the typed answers first, so nobody uploads documents only to be told a number is wrong.
      try {
        await api('/api/public/loan-requests/check', { method: 'POST', body });
      } catch (err) {
        if (err instanceof ApiError && err.status === 400 && Object.keys(err.fields).length) {
          showProblems({ ...err.fields, ...fileErrors });
          return;
        }
        throw err;
      }
      if (Object.keys(fileErrors).length) { showProblems(fileErrors); return; }
      if (total > MAX_TOTAL_BYTES) {
        setFailure('Your documents are too large together (over 40 MB). Please remove some pages or send smaller photos.');
        return;
      }

      setProgress(0);
      setPhase('uploading');
      let res: { reference: string };
      if (info?.directUploads) {
        // On Vercel: documents go straight to file storage, then the form names them.
        const chosen = DOCUMENTS.flatMap((d) => picks[d.kind].map((p) => ({ kind: d.kind, file: p.file })));
        const files = await uploadDocuments(chosen, setProgress);
        res = await api<{ reference: string }>('/api/public/loan-requests', { method: 'POST', body: { data: body, files } });
      } else {
        const data = new FormData();
        data.append('data', JSON.stringify(body));
        for (const d of DOCUMENTS) for (const p of picks[d.kind]) data.append(d.kind, p.file, p.file.name);
        res = await upload<{ reference: string }>('/api/public/loan-requests', data, setProgress);
      }
      setDone({
        reference: res.reference, name: form.fullName.trim().split(/\s+/)[0] ?? '', mobile: form.mobile,
        meeting: meetingLabel(form.meetingDate, form.meetingTime),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length) showProblems(err.fields);
      else setFailure(err instanceof Error ? err.message : 'Could not send your application.');
    } finally {
      setPhase('idle');
    }
  }

  const field = (key: string, label: string, input: ReactNode, hint?: string) => (
    <label className={`field${errors[key] ? ' invalid' : ''}`}>
      <span>{label}</span>
      {input}
      {errors[key] ? <span className="error" role="alert">{errors[key]}</span> : hint ? <span className="hint">{hint}</span> : null}
    </label>
  );

  const text = (name: keyof Form, props: Record<string, unknown> = {}) => (
    <input
      className="input"
      name={name}
      value={form[name] as string}
      onChange={(e) => set(name, e.target.value as never)}
      aria-invalid={Boolean(errors[name])}
      {...props}
    />
  );

  const select = (name: keyof Form, options: string[], placeholder?: string) => (
    <select className="select" name={name} value={form[name] as string} onChange={(e) => set(name, e.target.value as never)} aria-invalid={Boolean(errors[name])}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  const isBusiness = form.customerType === 'Business';
  const busy = phase !== 'idle';

  return (
    <>
      <PageHero
        name="Apply"
        title={done ? 'Application received' : 'Apply for a loan today'}
        lead={done ? undefined : 'Takes about five minutes. Choose a time to bring your item in, and a loan officer will call you to confirm.'}
      />
      <section className="section apply-section">
        <div className="container">
          {done ? (
            <div className="apply-done card">
              <CircleCheckBig size={48} className="done-icon" aria-hidden />
              <h2>Thank you{done.name ? `, ${done.name}` : ''}. We have your application.</h2>
              <p className="ref">Your reference: <strong>{done.reference}</strong></p>
              <p className="done-meeting">
                <CalendarClock size={20} aria-hidden />
                <span>Valuation visit: <strong>{done.meeting}</strong>, at our {OFFICES.join(' or ')} office</span>
              </p>
              <p>We will call you on <strong>{done.mobile}</strong> to confirm the time and which office. When you come in, please bring:</p>
              <ul>
                <li>Your original {ID_DOC[form.idType] ?? form.idType ?? 'ID'}</li>
                <li>The item you are pledging ({form.collateralDescription || form.collateralType})</li>
                <li>Proof that it belongs to you{info?.ownershipDocs.length ? ` (${info.ownershipDocs.filter((d) => d !== 'Other').slice(0, 3).join(', ')})` : ''}</li>
              </ul>
              <a className="btn btn-primary" href={`tel:${PHONES[0].tel}`}><Phone size={16} aria-hidden /> Call us on {PHONES[0].label}</a>
            </div>
          ) : state.status === 'error' ? (
            <p className="notice info"><Phone size={16} aria-hidden /> Online applications are unavailable right now. Please call or WhatsApp us on {PHONES.map((p) => p.label).join(' or ')}, or visit our office in {OFFICES.join(' or ')}.</p>
          ) : (
            <form className="apply-grid" onSubmit={submit} noValidate>
              <div className="apply-main card">
                <div className="ready-box">
                  <ListChecks size={22} aria-hidden />
                  <div>
                    <b>Before you start, have these ready</b>
                    <p>
                      Photos or scans of your {ID_DOC[form.idType] ?? 'ID'}, a bank slip or mobile money statement, photos of your item and
                      proof of residence, plus the names and numbers of two next of kin.
                    </p>
                  </div>
                </div>

                <fieldset>
                  <legend><span>1</span> About you</legend>
                  <div className="grid-2">
                    {field('customerType', 'Applying as', select('customerType', info?.customerTypes ?? []))}
                    {field('fullName', isBusiness ? 'Business name' : 'Full name', text('fullName', { autoComplete: 'name', required: true }))}
                    {field('idType', 'ID type', select('idType', info?.idTypes ?? []))}
                    {field('idNumber', 'ID number', text('idNumber', { placeholder: form.idType === 'NRC' ? '123456/10/1' : '', required: true }))}
                    {field('mobile', 'Mobile number', text('mobile', { type: 'tel', autoComplete: 'tel', placeholder: '097 123 4567', required: true }))}
                    {field('email', 'Email (optional)', text('email', { type: 'email', autoComplete: 'email' }))}
                    {!isBusiness && field('gender', 'Gender (optional)', select('gender', info?.genders ?? [], 'Prefer not to say'))}
                    {field('town', 'Town', text('town', { autoComplete: 'address-level2', required: true }))}
                    {field('address', 'Residential or business address', text('address', { autoComplete: 'street-address' }))}
                    {field('occupation', isBusiness ? 'Type of business' : 'Occupation', text('occupation'))}
                    {!isBusiness && field('employer', 'Company you work for', text('employer', { autoComplete: 'organization', required: true }), 'If you run your own business, write Self-employed.')}
                    {field('sector', 'Sector', select('sector', info?.sectors ?? [], 'Choose…'))}
                    {field('monthlyIncome', 'Monthly income (K)', text('monthlyIncome', { type: 'number', inputMode: 'decimal', min: 0 }), 'Helps us check the loan is affordable.')}
                  </div>
                </fieldset>

                <fieldset>
                  <legend><span>2</span> Next of kin</legend>
                  <p className="fieldset-hint">Two people we can call if we cannot reach you. They must be two different people, not you.</p>
                  {form.nextOfKin.map((k, i) => (
                    <div key={i} className="kin-block">
                      <p className="kin-title">Next of kin {i + 1}</p>
                      <div className="grid-3">
                        {field(`kin${i}.name`, 'Full name', (
                          <input className="input" name={`kin${i}.name`} value={k.name} onChange={(e) => setKin(i, 'name', e.target.value)} aria-invalid={Boolean(errors[`kin${i}.name`])} autoComplete="off" />
                        ))}
                        {field(`kin${i}.relationship`, 'Relationship to you', (
                          <select className="select" name={`kin${i}.relationship`} value={k.relationship} onChange={(e) => setKin(i, 'relationship', e.target.value)} aria-invalid={Boolean(errors[`kin${i}.relationship`])}>
                            <option value="">Choose…</option>
                            {KIN_RELATIONSHIPS.map((r) => <option key={r}>{r}</option>)}
                          </select>
                        ))}
                        {field(`kin${i}.mobile`, 'Mobile number', (
                          <input className="input" type="tel" name={`kin${i}.mobile`} value={k.mobile} onChange={(e) => setKin(i, 'mobile', e.target.value)} aria-invalid={Boolean(errors[`kin${i}.mobile`])} placeholder="096 123 4567" autoComplete="off" />
                        ))}
                      </div>
                    </div>
                  ))}
                </fieldset>

                <fieldset>
                  <legend><span>3</span> Your loan</legend>
                  <div className="grid-2">
                    {field('amount', 'Amount (K)', text('amount', { type: 'number', inputMode: 'decimal', min: 100, step: 50, required: true }))}
                    {field('productCode', 'Term', (
                      <select className="select" name="productCode" value={form.productCode} onChange={(e) => set('productCode', e.target.value)}>
                        {info?.products.map((p) => <option key={p.code} value={p.code}>{p.name}, {pct(p.rate, 0)} flat</option>)}
                      </select>
                    ))}
                    {field('frequency', 'Repayment', select('frequency', info?.frequencies ?? []))}
                    {field('purpose', 'What is the loan for? (optional)', text('purpose', { placeholder: 'e.g. school fees, stock, medical' }))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend><span>4</span> Your security</legend>
                  <div className="grid-2">
                    {field('collateralType', 'Item type', select('collateralType', info?.collateralRules.map((c) => c.type) ?? []))}
                    {field('collateralValue', 'Estimated value (K, optional)', text('collateralValue', { type: 'number', inputMode: 'decimal', min: 0 }))}
                  </div>
                  {field('collateralDescription', 'Describe the item', (
                    <textarea
                      className="textarea"
                      name="collateralDescription"
                      value={form.collateralDescription}
                      onChange={(e) => set('collateralDescription', e.target.value)}
                      placeholder="e.g. Toyota Corolla 2012, white, registration ABC 1234"
                      rows={3}
                      aria-invalid={Boolean(errors.collateralDescription)}
                    />
                  ))}
                </fieldset>

                <fieldset>
                  <legend><span>5</span> Documents</legend>
                  <p className="fieldset-hint">Clear phone photos are fine, or PDF scans. Up to 8 MB each; large photos are made smaller before sending.</p>
                  <div className="doc-list">
                    {DOCUMENTS.map((d) => {
                      const list = picks[d.kind];
                      const err = errors[`files.${d.kind}`];
                      const full = list.length >= d.maxFiles;
                      const label = d.kind === 'id' ? `Copy of your ${ID_DOC[form.idType] ?? form.idType}` : d.label;
                      return (
                        <div key={d.kind} className={`doc-group${err ? ' invalid' : ''}${list.length ? ' has-files' : ''}`}>
                          <div className="doc-head">
                            <span className="doc-icon">{list.length ? <CircleCheck size={20} aria-hidden /> : <Paperclip size={20} aria-hidden />}</span>
                            <div className="doc-text">
                              <b>{label}</b>
                              <span>{d.hint}{d.maxFiles > 1 ? ` Up to ${d.maxFiles} files.` : ''}</span>
                            </div>
                            <label className={`btn btn-ghost btn-sm doc-add${full || preparing ? ' disabled' : ''}`}>
                              {preparing === d.kind ? <span className="spinner tiny" aria-hidden /> : <Upload size={15} aria-hidden />}
                              {list.length ? 'Add more' : 'Add file'}
                              <input
                                type="file"
                                className="sr-only"
                                name={`files.${d.kind}`}
                                accept={ACCEPT_ATTR}
                                multiple={d.maxFiles > 1}
                                disabled={full || preparing !== null || busy}
                                aria-label={`${label}: add file`}
                                aria-invalid={Boolean(err)}
                                onChange={(e) => { void addFiles(d.kind, e.target.files); e.target.value = ''; }}
                              />
                            </label>
                          </div>
                          {list.length > 0 && (
                            <ul className="doc-files">
                              {list.map((p) => (
                                <li key={p.key}>
                                  {p.preview
                                    ? <img src={p.preview} alt="" className="doc-thumb" />
                                    : <span className="doc-thumb pdf"><FileText size={18} aria-hidden /></span>}
                                  <span className="doc-name">{p.file.name}</span>
                                  <small>{fileSize(p.file.size)}</small>
                                  <button type="button" className="doc-remove" aria-label={`Remove ${p.file.name}`} onClick={() => removeFile(d.kind, p.key)} disabled={busy}>
                                    <X size={16} aria-hidden />
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                          {err && <span className="error" role="alert">{err}</span>}
                        </div>
                      );
                    })}
                  </div>
                </fieldset>

                <fieldset>
                  <legend><span>6</span> Valuation visit</legend>
                  <p className="fieldset-hint">
                    When will you bring your item to our office in {OFFICES.join(' or ')}? A loan officer will call you to confirm the time and the office.
                  </p>
                  <div className={`field${errors.meetingDate ? ' invalid' : ''}`} role="radiogroup" aria-labelledby={ids.day}>
                    <span id={ids.day}>Day</span>
                    <div className="day-grid">
                      {days.map((d) => {
                        const p = dayParts(d);
                        return (
                          <label key={d} className="day-chip">
                            <input type="radio" name="meetingDate" value={d} checked={form.meetingDate === d} onChange={() => pickDay(d)} aria-label={meetingLabel(d, '')} />
                            <span aria-hidden><small>{p.weekday}</small><b>{p.day}</b><small>{p.month}</small></span>
                          </label>
                        );
                      })}
                    </div>
                    {errors.meetingDate && <span className="error" role="alert">{errors.meetingDate}</span>}
                  </div>
                  {form.meetingDate && (
                    <div className={`field${errors.meetingTime ? ' invalid' : ''}`} role="radiogroup" aria-labelledby={ids.time}>
                      <span id={ids.time}>Time on {meetingLabel(form.meetingDate, '')}</span>
                      <div className="time-grid">
                        {meetingSlots(form.meetingDate).map((t) => (
                          <label key={t} className="time-chip">
                            <input type="radio" name="meetingTime" value={t} checked={form.meetingTime === t} onChange={() => set('meetingTime', t)} />
                            <span>{t}</span>
                          </label>
                        ))}
                      </div>
                      {errors.meetingTime && <span className="error" role="alert">{errors.meetingTime}</span>}
                    </div>
                  )}
                </fieldset>

                <label className={`check consent${errors.consent ? ' invalid' : ''}`}>
                  <input type="checkbox" name="consent" checked={form.consent} onChange={(e) => set('consent', e.target.checked)} />
                  <span>
                    I agree that CreditFlow may use these details and documents to assess my application and contact me and my next of kin about it.
                    {errors.consent && <span className="error" role="alert"> {errors.consent}</span>}
                  </span>
                </label>

                {failure && <p className="notice bad" role="alert">{failure}</p>}

                <button type="submit" className="btn btn-primary submit-btn" disabled={busy || !info || preparing !== null}>
                  {busy ? <span className="spinner small" aria-hidden /> : <Send size={18} aria-hidden />}
                  {phase === 'checking' ? 'Checking…' : phase === 'uploading' ? (progress < 1 ? `Sending documents… ${Math.round(progress * 100)}%` : 'Saving…') : 'Send my application'}
                </button>
                {phase === 'uploading' && (
                  <div className="upload-bar" role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                  </div>
                )}
                <p className="privacy-note"><LockKeyhole size={14} aria-hidden /> Your details and documents go only to CreditFlow staff and are never shared.</p>
              </div>

              <aside className="apply-summary" aria-label="Loan summary">
                <p className="result-label">Your loan at a glance</p>
                {q && product ? (
                  <>
                    <p className="result-big">{money(q.totalRepayable)}</p>
                    <p className="result-sub">to repay over {product.termDays} days</p>
                    <dl className="result-rows">
                      <div><dt>You receive</dt><dd>{money(q.cashReceived)}</dd></div>
                      <div><dt>Interest ({pct(product.rate, 0)} flat)</dt><dd>{money(q.interest)}</dd></div>
                      <div>
                        <dt>{q.instalments === 1 ? 'Single payment' : `${q.instalments} ${form.frequency.toLowerCase()} payments`}</dt>
                        <dd>{money(q.instalmentAmount)}</dd>
                      </div>
                    </dl>
                  </>
                ) : (
                  <p className="result-sub">Enter an amount to see your repayment.</p>
                )}
                <dl className="result-rows summary-progress">
                  <div><dt>Documents added</dt><dd>{docsAdded} of {DOCUMENTS.length}</dd></div>
                  <div><dt>Valuation visit</dt><dd>{form.meetingDate ? shortMeeting(form.meetingDate, form.meetingTime) : 'Not chosen'}</dd></div>
                </dl>
              </aside>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
