// Fills in the office's printed loan agreement (agreement-template.pdf, three pages) for an
// approved application, in the browser. The form's design stays exactly as it is: the values go
// into its boxes and onto its lines, its tick boxes are ticked, and the client's ID copies are
// placed on page 3. Anything the system does not know (date of birth, transaction reference,
// signatures…) is left blank to be written by hand. pdf-lib is loaded only when an agreement is made.
//
// Positions are PDF points measured from the form (origin bottom-left): boxes are [x0, y0, x1, y1],
// lines are [x0, baseline, x1]. If the form's design changes, measure them again.
import type { PDFDocument, PDFFont, PDFPage, RGB } from 'pdf-lib';
import { amountInWords } from '../../shared/agreement.ts';
import type { Agreement, LoanRequest } from '../../shared/types.ts';
import { date as longDate, pct } from '../lib/format.ts';
import { toJpeg } from '../lib/images.ts';
import templateUrl from './agreement-template.pdf?url';

type Box = readonly [number, number, number, number];
type Line = readonly [number, number, number];

const PAGE1 = {
  agreementNo: [346.5, 743.1, 423] as Line,
  day: [450, 743.1, 475.5] as Line,
  month: [483, 743.1, 509.2] as Line,
  year: [516.7, 743.1, 556.5] as Line,
  address1: [413.2, 719.9, 556.5] as Line,
  address2: [39, 704.1, 214.5] as Line,
  licence: [272.2, 704.1, 362.2] as Line,

  fullName: [37.1, 636.3, 367.1, 668.5] as Box,
  idNumber: [371.6, 636.3, 558.4, 668.5] as Box,
  gender: [168.4, 600.3, 249.4, 632.5] as Box,
  phone: [253.1, 600.3, 403.9, 632.5] as Box,
  address: [37.1, 563.5, 383.6, 595.8] as Box,
  email: [387.4, 563.5, 558.4, 595.8] as Box,
  occupation: [37.1, 527.5, 219.4, 559.8] as Box,
  employer: [223.9, 527.5, 428.6, 559.8] as Box,
  income: [433.1, 527.5, 558.4, 559.8] as Box,
  kinName: [37.1, 491.5, 264.4, 523.8] as Box,
  kinRelationship: [268.1, 491.5, 399.4, 523.8] as Box,
  kinPhone: [403.1, 491.5, 558.4, 523.8] as Box,

  amount: [37.1, 426.3, 213.4, 458.5] as Box,
  amountWords: [217.1, 426.3, 558.4, 458.5] as Box,
  /** The printed table of terms: its tick box, the rate printed for it, and that rate's baseline. */
  terms: [
    { days: 7, tick: [58.1, 393.3, 67.1, 402.3] as Box, printed: 0.15, rateBaseline: 395.1 },
    { days: 14, tick: [58.1, 377.5, 67.1, 386.5] as Box, printed: 0.18, rateBaseline: 379.4 },
    { days: 21, tick: [58.1, 361, 67.1, 370.8] as Box, printed: 0.22, rateBaseline: 362.9 },
    { days: 30, tick: [58.1, 345.3, 67.1, 354.3] as Box, printed: 0.35, rateBaseline: 347.1 },
  ],
  rateX: 377,
  interest: [37.1, 305.5, 208.1, 337.8] as Box,
  total: [211.9, 305.5, 382.9, 337.8] as Box,
  dueDate: [387.4, 305.5, 558.4, 337.8] as Box,
  disbursementDate: [37.1, 269.5, 208.1, 301.8] as Box,
  method: [211.9, 269.5, 382.9, 301.8] as Box,
  once: [97.1, 255.3, 106.9, 264.3] as Box,
  weekly: [202.1, 255.3, 211.9, 264.3] as Box,
  weeklyAmount: [258, 257.1, 320.2] as Line,
  daily: [335.6, 255.3, 344.6, 264.3] as Box,
  dailyAmount: [382.5, 257.1, 444.7] as Line,

  itemType: [37.1, 186.3, 212.6, 218.5] as Box,
  makeModel: [217.1, 186.3, 406.1, 218.5] as Box,
  condition: [409.9, 186.3, 558.4, 218.5] as Box,
  serial: [37.1, 150.3, 295.9, 182.5] as Box,
  accessories: [299.6, 150.3, 558.4, 182.5] as Box,
  value: [37.1, 114.3, 212.6, 146.5] as Box,
  storage: [341.6, 114.3, 558.4, 146.5] as Box,
  heldByLender: [118.9, 100, 127.9, 109] as Box,
  heldByBorrower: [187.1, 100, 196.9, 109] as Box,
  /** Free space under "Asset is held by", above the footer: the payment plan in words. */
  notes: { x0: 36.8, x1: 558.7, top: 84 },
};
const PAGE2 = {
  agreementNo: [465.7, 804.6, 556.5] as Line,
  borrowerName: [72, 328.4, 198] as Line,
  borrowerId: [78.7, 279.6, 198] as Line,
  received: [165, 218.1, 250.5] as Line,
};
const PAGE3 = {
  agreementNo: [465.7, 804.6, 556.5] as Line,
  clientName: [92.2, 737.9, 255] as Line,
  idNumber: [298.5, 737.9, 406.5] as Line,
  agreementNo2: [477, 737.9, 556.5] as Line,
  idFront: [113.2, 484.4, 482.2, 728.1] as Box,
  idBack: [113.2, 233.1, 482.2, 476.9] as Box,
};

/** Box padding, matching the form's labels. */
const PAD = 5.6;
/** Baselines (above the box's bottom edge) when a box holds two lines. */
const TWO_LINES = [11.2, 3.4];

export const agreementFileName = (r: LoanRequest) =>
  `Loan agreement ${r.decision?.agreement?.number ?? r.id} - ${r.fullName}.pdf`.replace(/[\\/:*?"<>|]+/g, ' ');

let template: Promise<ArrayBuffer> | null = null;
function loadTemplate(): Promise<ArrayBuffer> {
  template ??= fetch(templateUrl).then((res) => {
    if (!res.ok) throw new Error('Could not load the agreement form. Check the connection and try again.');
    return res.arrayBuffer();
  });
  template.catch(() => { template = null; });
  return template;
}

const amountText = (n: number) => n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dayMonthYear = (iso: string) => { const [y, m, d] = iso.split('-'); return { d, m, y }; };

export async function agreementPdf(r: LoanRequest): Promise<Blob> {
  const a = r.decision?.agreement;
  if (!a) throw new Error('This application has no agreement.');
  const [{ PDFDocument, StandardFonts, rgb }, bytes] = await Promise.all([import('pdf-lib'), loadTemplate()]);
  const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const INK = hex('#10264a');
  const TEAL = hex('#0b7f7b');
  const WHITE = rgb(1, 1, 1);

  const doc = await PDFDocument.load(bytes);
  doc.setTitle(`Loan agreement ${a.number}`);
  doc.setAuthor(a.lender.name);
  doc.setSubject(`Collateral loan agreement between ${a.lender.name} and ${r.fullName}`);
  doc.setCreator('CreditFlow');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const [p1, p2, p3] = doc.getPages();
  if (!p3) throw new Error('The agreement form is incomplete.');

  // The standard PDF fonts cover Western European letters only; anything else becomes its
  // closest plain letter, or "?", rather than breaking the document.
  const okChar = new Map<string, boolean>();
  const clean = (s: string) => [...s.replace(/\s+/g, ' ').trim()].map((ch) => {
    if (!okChar.has(ch)) { try { regular.encodeText(ch); okChar.set(ch, true); } catch { okChar.set(ch, false); } }
    if (okChar.get(ch)) return ch;
    const plain = ch.normalize('NFD')[0] ?? '';
    try { regular.encodeText(plain); return plain; } catch { return '?'; }
  }).join('');

  function wrap(s: string, max: number, size: number, font: PDFFont): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of s.split(' ').filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= max) { line = next; continue; }
      if (line) lines.push(line);
      line = word;
      while (font.widthOfTextAtSize(line, size) > max && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > max) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
    if (line) lines.push(line);
    return lines;
  }
  const ellipsis = (s: string, max: number, size: number, font: PDFFont) => {
    if (font.widthOfTextAtSize(s, size) <= max) return s;
    let t = s;
    while (t.length > 1 && font.widthOfTextAtSize(`${t}…`, size) > max) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  };
  /** The largest size from `from` down to `to` at which the text fits, or null. */
  const fitSize = (s: string, max: number, from: number, to: number, font: PDFFont) => {
    for (let size = from; size >= to; size -= 0.25) if (font.widthOfTextAtSize(s, size) <= max) return size;
    return null;
  };

  /** A value in one of the form's labelled boxes: one line, or two smaller ones if long. */
  function box(page: PDFPage, [x0, y0, x1]: Box, value: string, { font = regular, color = INK }: { font?: PDFFont; color?: RGB } = {}) {
    const s = clean(value);
    if (!s) return;
    const max = x1 - x0 - 2 * PAD;
    const size = fitSize(s, max, 10, 7.75, font);
    if (size) { page.drawText(s, { x: x0 + PAD, y: y0 + 8.5, size, font, color }); return; }
    const lines = wrap(s, max, 7.5, font);
    const two = lines.length > 2 ? [lines[0], ellipsis(lines.slice(1).join(' '), max, 7.5, font)] : lines;
    two.forEach((line, i) => page.drawText(line, { x: x0 + PAD, y: y0 + TWO_LINES[i], size: 7.5, font, color }));
  }
  /** Two separate lines in one box (the two next of kin). */
  function boxLines(page: PDFPage, [x0, y0, x1]: Box, values: string[]) {
    const max = x1 - x0 - 2 * PAD;
    values.slice(0, 2).forEach((v, i) => {
      const s = clean(v);
      if (!s) return;
      const size = fitSize(s, max, 8, 6.5, regular) ?? 6.5;
      page.drawText(ellipsis(s, max, size, regular), { x: x0 + PAD, y: y0 + TWO_LINES[i], size, font: regular, color: INK });
    });
  }
  /** A value written on one of the form's blank lines. */
  function onLine(page: PDFPage, [x0, baseline, x1]: Line, value: string, { center = false, font = regular } = {}) {
    const s = clean(value);
    if (!s) return;
    const max = x1 - x0 - 4;
    const size = fitSize(s, max, 9, 6, font) ?? 6;
    const text = ellipsis(s, max, size, font);
    const w = font.widthOfTextAtSize(text, size);
    page.drawText(text, { x: center ? x0 + (x1 - x0 - w) / 2 : x0 + 2, y: baseline, size, font, color: INK });
  }
  /** A tick in one of the form's square tick boxes. */
  function tick(page: PDFPage, [x0, , x1, y1]: Box) {
    const s = (x1 - x0) / 9;
    page.drawSvgPath('M 1.6 4.9 L 3.9 7.3 L 8.2 1.6', { x: x0, y: y1, scale: s, borderColor: TEAL, borderWidth: 1.5, borderLineCap: 1 });
  }

  // ---- Page 1: parties, client, loan, collateral ----
  const today = dayMonthYear(a.date);
  onLine(p1, PAGE1.agreementNo, a.number, { font: bold });
  onLine(p1, PAGE1.day, today.d, { center: true });
  onLine(p1, PAGE1.month, today.m, { center: true });
  onLine(p1, PAGE1.year, today.y, { center: true });
  // The lender's address runs over the end of the first line and the start of the second.
  const address = clean(a.lender.address);
  const first = wrap(address, PAGE1.address1[2] - PAGE1.address1[0] - 4, 8.6, regular);
  if (first.length) {
    onLine(p1, PAGE1.address1, first[0]);
    onLine(p1, PAGE1.address2, address.slice(first[0].length).trim());
  }
  // The workbook ships with a description in the licence cell; print only an actual number.
  if (/\d/.test(a.lender.licenceNumber)) onLine(p1, PAGE1.licence, a.lender.licenceNumber);

  box(p1, PAGE1.fullName, r.fullName, { font: bold });
  box(p1, PAGE1.idNumber, /nrc/i.test(r.idType) || !r.idType ? r.idNumber : `${r.idType}: ${r.idNumber}`);
  box(p1, PAGE1.gender, r.gender === 'N/A' ? '' : r.gender);
  box(p1, PAGE1.phone, r.mobile);
  const town = r.town && !r.address.toLowerCase().includes(r.town.toLowerCase()) ? r.town : '';
  box(p1, PAGE1.address, [r.address, town].filter(Boolean).join(', '));
  box(p1, PAGE1.email, r.email);
  box(p1, PAGE1.occupation, r.occupation);
  box(p1, PAGE1.employer, r.employer);
  box(p1, PAGE1.income, r.monthlyIncome ? amountText(r.monthlyIncome) : '');
  const kin = r.nextOfKin.filter((k) => k.name);
  boxLines(p1, PAGE1.kinName, kin.map((k) => k.name));
  boxLines(p1, PAGE1.kinRelationship, kin.map((k) => k.relationship));
  boxLines(p1, PAGE1.kinPhone, kin.map((k) => k.mobile));

  box(p1, PAGE1.amount, amountText(a.principal), { font: bold });
  box(p1, PAGE1.amountWords, amountInWords(a.principal));
  const term = PAGE1.terms.find((t) => t.days === a.termDays);
  if (term) {
    tick(p1, term.tick);
    // An agreement at a rate other than the one printed (an older rate) shows its own rate.
    if (Math.abs(term.printed - a.rate) > 1e-9) {
      p1.drawRectangle({ x: PAGE1.rateX - 2, y: term.rateBaseline - 3, width: 32, height: 13.5, color: WHITE });
      p1.drawText(pct(a.rate), { x: PAGE1.rateX, y: term.rateBaseline, size: 10, font: bold, color: TEAL });
    }
  }
  box(p1, PAGE1.interest, amountText(a.interest));
  box(p1, PAGE1.total, amountText(a.totalRepayable), { font: bold });
  box(p1, PAGE1.dueDate, longDate(a.maturityDate));
  box(p1, PAGE1.disbursementDate, longDate(a.disbursementDate));
  box(p1, PAGE1.method, a.payoutMethod ?? '');
  if (a.frequency === 'Weekly') { tick(p1, PAGE1.weekly); onLine(p1, PAGE1.weeklyAmount, amountText(a.instalmentAmount)); }
  else if (a.frequency === 'Daily') { tick(p1, PAGE1.daily); onLine(p1, PAGE1.dailyAmount, amountText(a.instalmentAmount)); }
  else if (a.instalments === 1) tick(p1, PAGE1.once);

  const c = a.collateral;
  box(p1, PAGE1.itemType, c.type);
  box(p1, PAGE1.makeModel, c.description);
  box(p1, PAGE1.condition, c.condition ?? '');
  box(p1, PAGE1.serial, c.serial);
  box(p1, PAGE1.accessories, c.accessories ?? '');
  box(p1, PAGE1.value, amountText(c.marketValue));
  box(p1, PAGE1.storage, c.heldBy === 'Borrower' ? '' : c.storageLocation ?? '');
  if (c.heldBy === 'CreditFlow') tick(p1, PAGE1.heldByLender);
  else if (c.heldBy === 'Borrower') tick(p1, PAGE1.heldByBorrower);

  const notes = [planInWords(a)];
  if (!term) notes.push(`Loan term: ${a.termDays} days, interest ${pct(a.rate)} for the term.`);
  if (a.fee > 0) notes.push(`A processing fee of K${amountText(a.fee)} (${pct(a.feeRate)}) is deducted when the loan is paid out, so the Borrower receives K${amountText(a.cashReceived)}.`);
  let y = PAGE1.notes.top;
  for (const [i, note] of notes.entries()) {
    const label = i === 0 ? 'Payment plan: ' : '';
    const lines = wrap(clean(note), PAGE1.notes.x1 - PAGE1.notes.x0 - bold.widthOfTextAtSize(label, 8.2), 8.2, regular);
    lines.forEach((line, j) => {
      if (j === 0 && label) p1.drawText(label, { x: PAGE1.notes.x0, y, size: 8.2, font: bold, color: INK });
      p1.drawText(line, { x: PAGE1.notes.x0 + (j === 0 ? bold.widthOfTextAtSize(label, 8.2) : 0), y, size: 8.2, font: regular, color: INK });
      y -= 11;
    });
  }

  // ---- Page 2: terms (printed), signatures ----
  onLine(p2, PAGE2.agreementNo, a.number, { font: bold });
  onLine(p2, PAGE2.borrowerName, r.fullName);
  onLine(p2, PAGE2.borrowerId, r.idNumber);
  onLine(p2, PAGE2.received, amountText(a.cashReceived));

  // ---- Page 3: ID copies, collateral return ----
  onLine(p3, PAGE3.agreementNo, a.number, { font: bold });
  onLine(p3, PAGE3.clientName, r.fullName);
  onLine(p3, PAGE3.idNumber, r.idNumber);
  onLine(p3, PAGE3.agreementNo2, a.number);
  await placeIdCopies(doc, p3, r, WHITE);

  const out = await doc.save();
  return new Blob([out as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

/** "4 weekly payments: K305.00 on 14 Dec 2026, …" in plain words, for the space on page 1. */
function planInWords(a: Agreement): string {
  const plan = a.schedule;
  const last = plan.at(-1);
  if (!last || plan.length === 1) return `one payment of K${amountText(a.totalRepayable)} on ${longDate(a.maturityDate)}.`;
  const kind = a.frequency === 'Daily' ? 'daily' : a.frequency === 'Weekly' ? 'weekly' : '';
  const count = `${plan.length} ${kind ? `${kind} ` : ''}payments`;
  if (plan.length <= 6) return `${count}: ${plan.map((p) => `K${amountText(p.amount)} on ${longDate(p.dueDate)}`).join(', ')}.`;
  const lastDiffers = last.amount !== a.instalmentAmount;
  return `${count} of K${amountText(a.instalmentAmount)}, the first on ${longDate(plan[0].dueDate)} and the last`
    + `${lastDiffers ? ` (K${amountText(last.amount)})` : ''} on ${longDate(last.dueDate)}. Total K${amountText(a.totalRepayable)}.`;
}

type IdSource = { kind: 'image'; bytes: ArrayBuffer } | { kind: 'pdf'; bytes: ArrayBuffer; page: number };

/**
 * The client's uploaded ID copies, in the NRC FRONT and NRC BACK boxes: the first two images,
 * or pages of an uploaded PDF. A copy that cannot be read leaves its box blank for a paper copy.
 */
async function placeIdCopies(doc: PDFDocument, page: PDFPage, r: LoanRequest, white: RGB) {
  const sources: IdSource[] = [];
  for (const f of r.files.filter((x) => x.kind === 'id')) {
    if (sources.length >= 2) break;
    try {
      const res = await fetch(`/api/admin/loan-requests/${encodeURIComponent(r.id)}/files/${f.id}`);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (f.type === 'application/pdf') {
        const bytes = await blob.arrayBuffer();
        const { PDFDocument } = await import('pdf-lib');
        const pages = (await PDFDocument.load(bytes)).getPageCount(); // throws for a locked (encrypted) PDF
        const take = Math.min(pages, 2 - sources.length);
        for (let i = 0; i < take; i++) sources.push({ kind: 'pdf', bytes, page: i });
      } else {
        const jpeg = await toJpeg(blob, 1600, 0.85);
        if (jpeg) sources.push({ kind: 'image', bytes: await jpeg.arrayBuffer() });
      }
    } catch {
      // Leave the box for a paper copy.
    }
  }
  for (const [i, src] of sources.slice(0, 2).entries()) {
    const [x0, y0, x1, y1] = i === 0 ? PAGE3.idFront : PAGE3.idBack;
    try {
      const art = src.kind === 'image' ? await doc.embedJpg(src.bytes) : (await doc.embedPdf(src.bytes, [src.page]))[0];
      const inset = 10;
      const scale = Math.min((x1 - x0 - 2 * inset) / art.width, (y1 - y0 - 2 * inset) / art.height);
      const w = art.width * scale;
      const h = art.height * scale;
      // Cover the "NRC FRONT / BACK" caption; the dashed border (rounded corners) stays.
      page.drawRectangle({ x: x0 + 7, y: y0 + 7, width: x1 - x0 - 14, height: y1 - y0 - 14, color: white });
      const at = { x: x0 + (x1 - x0 - w) / 2, y: y0 + (y1 - y0 - h) / 2, width: w, height: h };
      if (src.kind === 'image') page.drawImage(art as Awaited<ReturnType<PDFDocument['embedJpg']>>, at);
      else page.drawPage(art as Awaited<ReturnType<PDFDocument['embedPdf']>>[number], at);
    } catch {
      // Leave the box for a paper copy.
    }
  }
}
