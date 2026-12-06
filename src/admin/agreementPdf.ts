// Builds the loan agreement PDF for an approved application, in the browser. It follows the
// workbook's Key_Facts sheet: parties, the loan, the security, the payment plan, key terms and
// signatures. pdf-lib is loaded only when an agreement is made.
import type { PDFFont, PDFPage, RGB } from 'pdf-lib';
import { AGREEMENT_TERMS, BORROWER_DECLARATION } from '../../shared/agreement.ts';
import type { LoanRequest } from '../../shared/types.ts';
import { date, money, pct } from '../lib/format.ts';

const PAGE: [number, number] = [595.28, 841.89]; // A4
const M = 50;
const W = PAGE[0] - 2 * M;
const FOOT = 36;

export const agreementFileName = (r: LoanRequest) =>
  `Loan agreement ${r.decision?.agreement?.number ?? r.id} - ${r.fullName}.pdf`.replace(/[\\/:*?"<>|]+/g, ' ');

export async function agreementPdf(r: LoanRequest): Promise<Blob> {
  const a = r.decision?.agreement;
  if (!a) throw new Error('This application has no agreement.');
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const hex = (h: string): RGB => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  const NAVY = hex('#03366b');
  const TEAL = hex('#03a6a3');
  const INK = hex('#0f1b2d');
  const GREY = hex('#4a5566');
  const MUTED = hex('#6b7686');
  const LINE = hex('#d9e0e8');
  const TINT = hex('#f1f5f9');
  const WHITE = rgb(1, 1, 1);

  const doc = await PDFDocument.create();
  doc.setTitle(`Loan agreement ${a.number}`);
  doc.setAuthor(a.lender.name);
  doc.setSubject(`Loan agreement between ${a.lender.name} and ${r.fullName}`);
  doc.setCreator('CreditFlow');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await fetch('/brand/logo.png').then((res) => (res.ok ? res.arrayBuffer() : null)).then((b) => (b ? doc.embedPng(b) : null)).catch(() => null);

  // The standard PDF fonts cover Western European letters only; anything else becomes its
  // closest plain letter, or "?", rather than breaking the document.
  const okChar = new Map<string, boolean>();
  const clean = (s: string) => [...s.replace(/[\t\r\n]+/g, ' ')].map((ch) => {
    if (!okChar.has(ch)) { try { regular.encodeText(ch); okChar.set(ch, true); } catch { okChar.set(ch, false); } }
    if (okChar.get(ch)) return ch;
    const plain = ch.normalize('NFD')[0] ?? '';
    try { regular.encodeText(plain); return plain; } catch { return '?'; }
  }).join('');

  let page!: PDFPage;
  let y = 0;
  const newPage = () => { page = doc.addPage(PAGE); y = PAGE[1] - M; };
  const ensure = (h: number) => { if (y - h < M + FOOT) newPage(); };
  newPage();

  type Style = { size?: number; font?: PDFFont; color?: RGB };
  const width = (s: string, size: number, font = regular) => font.widthOfTextAtSize(clean(s), size);
  const draw = (s: string, x: number, baseline: number, { size = 10, font = regular, color = INK }: Style = {}) =>
    page.drawText(clean(s), { x, y: baseline, size, font, color });
  const drawRight = (s: string, right: number, baseline: number, style: Style = {}) =>
    draw(s, right - width(s, style.size ?? 10, style.font), baseline, style);

  function wrap(s: string, max: number, size: number, font = regular): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of clean(s).split(/\s+/).filter(Boolean)) {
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

  /** Wrapped text from the cursor down; returns nothing, moves the cursor. */
  function paragraph(s: string, { x = M, max = W, size = 10, font = regular, color = INK, gap = 4 }: Style & { x?: number; max?: number; gap?: number } = {}) {
    for (const line of wrap(s, max, size, font)) {
      ensure(size + gap);
      draw(line, x, y - size, { size, font, color });
      y -= size + gap;
    }
  }

  /** Section title; `keep` is how much of what follows must fit on the same page. */
  function heading(n: number, title: string, keep = 0) {
    ensure(40 + keep);
    y -= 14;
    page.drawRectangle({ x: M, y: y - 15, width: 3, height: 15, color: TEAL });
    draw(`${n}. ${title.toUpperCase()}`, M + 10, y - 11.5, { size: 10.5, font: bold, color: NAVY });
    y -= 24;
  }

  // ---------- letterhead ----------
  const headTop = y;
  if (logo) {
    const h = 38;
    page.drawImage(logo, { x: M, y: headTop - h, width: (logo.width / logo.height) * h, height: h });
  } else {
    draw(a.lender.name, M, headTop - 20, { size: 16, font: bold, color: NAVY });
  }
  const contact = [a.lender.name, a.lender.address, a.lender.phone ? `Tel. ${a.lender.phone}` : '', a.lender.licenceNumber ? `Licence no. ${a.lender.licenceNumber}` : '']
    .filter(Boolean);
  contact.forEach((line, i) => drawRight(line, M + W, headTop - 9 - i * 12, { size: i === 0 ? 10 : 8.5, font: i === 0 ? bold : regular, color: i === 0 ? NAVY : GREY }));
  y = headTop - Math.max(44, 12 * contact.length + 4);
  page.drawRectangle({ x: M, y, width: W, height: 2, color: NAVY });
  y -= 30;

  draw('LOAN AGREEMENT', M, y, { size: 20, font: bold, color: NAVY });
  draw('Key facts, terms and payment plan', M, y - 16, { size: 10, color: GREY });
  const refs: [string, string][] = [['Agreement no.', a.number], ['Date', date(a.date)], ['Application', r.id]];
  refs.forEach(([k, v], i) => {
    drawRight(v, M + W, y + 4 - i * 13, { size: 9.5, font: bold });
    drawRight(k, M + W - 92, y + 4 - i * 13, { size: 9, color: MUTED });
  });
  y -= 38;

  // ---------- 1. parties ----------
  heading(1, 'The parties');
  const colW = (W - 20) / 2;
  const party = (x: number, title: string, rows: string[]) => {
    let py = y;
    draw(title, x, py - 9, { size: 8.5, font: bold, color: MUTED });
    py -= 22;
    rows.filter(Boolean).forEach((row, i) => {
      for (const line of wrap(row, colW, i === 0 ? 11 : 9.5, i === 0 ? bold : regular)) {
        draw(line, x, py, { size: i === 0 ? 11 : 9.5, font: i === 0 ? bold : regular, color: i === 0 ? INK : GREY });
        py -= i === 0 ? 15 : 13;
      }
    });
    return y - py;
  };
  ensure(110);
  const leftH = party(M, 'THE LENDER', [a.lender.name, a.lender.address, a.lender.phone && `Tel. ${a.lender.phone}`, a.lender.licenceNumber && `Licence no. ${a.lender.licenceNumber}`]);
  const rightH = party(M + colW + 20, 'THE BORROWER', [
    r.fullName, `${r.idType} ${r.idNumber}`, `Mobile ${r.mobile}`, [r.address, r.town].filter(Boolean).join(', '), r.email,
  ]);
  y -= Math.max(leftH, rightH) + 4;

  // ---------- 2. the loan ----------
  heading(2, 'The loan');
  const facts = (rows: [string, string][], x: number, w: number, top: number) => {
    let fy = top;
    for (const [k, v] of rows) {
      draw(k, x, fy - 12, { size: 9.5, color: GREY });
      drawRight(v, x + w, fy - 12, { size: 9.5, font: bold });
      page.drawLine({ start: { x, y: fy - 18 }, end: { x: x + w, y: fy - 18 }, thickness: 0.5, color: LINE });
      fy -= 20;
    }
    return top - fy;
  };
  const left: [string, string][] = [
    ['Amount borrowed', money(a.principal)],
    [`Interest (${pct(a.rate)} flat for the term)`, money(a.interest)],
    [`Processing fee${a.feeRate ? ` (${pct(a.feeRate)})` : ''}`, money(a.fee)],
    ['Cash you receive', money(a.cashReceived)],
  ];
  if (r.purpose) left.push(['Purpose', r.purpose.length > 30 ? `${r.purpose.slice(0, 29)}…` : r.purpose]);
  const last = a.schedule[a.schedule.length - 1];
  const right: [string, string][] = [
    ['Term', `${a.termDays} days`],
    ['Repayment', a.frequency],
    ['Number of payments', String(a.instalments)],
    [a.instalments === 1 ? 'Payment' : 'Each payment', money(a.instalmentAmount)],
  ];
  if (last && last.amount !== a.instalmentAmount) right.push(['Last payment', money(last.amount)]);
  ensure(20 * Math.max(left.length, right.length) + 70);
  const factsH = Math.max(facts(left, M, colW, y), facts(right, M + colW + 20, colW, y));
  y -= factsH + 10;

  page.drawRectangle({ x: M, y: y - 34, width: W, height: 34, color: NAVY });
  draw('TOTAL YOU MUST REPAY', M + 14, y - 21.5, { size: 11, font: bold, color: WHITE });
  drawRight(money(a.totalRepayable), M + W - 14, y - 22.5, { size: 15, font: bold, color: WHITE });
  y -= 48;
  paragraph(
    `Money paid out on ${date(a.disbursementDate)}. Final payment due on ${date(a.maturityDate)}. `
    + `Annualised cost (interest and fee, simple, not compounded): ${pct(a.annualisedCost, 0)} a year.`,
    { size: 9, color: GREY },
  );

  // ---------- 3. security ----------
  heading(3, 'Security (collateral)', 60);
  const c = a.collateral;
  const secRows: [string, string][] = [
    ['Item', `${c.type}: ${c.description}`],
    ['Serial / registration no.', c.serial || 'Not recorded'],
    ['Market value at valuation', money(c.marketValue)],
    ['Forced-sale value', money(c.forcedSaleValue)],
  ];
  for (const [k, v] of secRows) {
    const lines = wrap(v, W - 170, 9.5, bold);
    ensure(lines.length * 13 + 8);
    draw(k, M, y - 12, { size: 9.5, color: GREY });
    lines.forEach((line, i) => draw(line, M + 170, y - 12 - i * 13, { size: 9.5, font: bold }));
    y -= lines.length * 13 + 7;
    page.drawLine({ start: { x: M, y: y + 1 }, end: { x: M + W, y: y + 1 }, thickness: 0.5, color: LINE });
  }

  // ---------- 4. payment plan ----------
  const n = a.schedule.length;
  const cols = n <= 12 ? 1 : n <= 26 ? 2 : 3;
  const perCol = Math.ceil(n / cols);
  const rowH = 16;
  const freshRoom = Math.floor((PAGE[1] - 2 * M - FOOT - rowH - 6) / rowH);
  // Keep the heading with the whole table when the table fits on one page, else with its first rows.
  heading(4, 'Payment plan', perCol <= freshRoom ? rowH * (perCol + 1) + 6 : rowH * 5);
  const gutter = 18;
  const cw = cols === 1 ? W * 0.6 : (W - gutter * (cols - 1)) / cols;
  for (let start = 0; start < perCol;) {
    // As many rows as fit on this page (all of them, unless the plan is very long).
    const room = Math.max(1, Math.floor((y - M - FOOT - rowH - 6) / rowH));
    const take = Math.min(perCol - start, room);
    const atTop = y >= PAGE[1] - M;
    // Start the table on a new page rather than split it, when it fits on one.
    if (!atTop && take < perCol - start && (room < 3 || perCol - start <= freshRoom)) { newPage(); continue; }
    for (let col = 0; col < cols; col++) {
      const x = M + col * (cw + gutter);
      const rows = a.schedule.slice(col * perCol + start, col * perCol + start + take);
      if (!rows.length) continue;
      page.drawRectangle({ x, y: y - rowH, width: cw, height: rowH, color: TINT });
      draw('No.', x + 6, y - 11.5, { size: 8.5, font: bold, color: GREY });
      draw('Due date', x + 36, y - 11.5, { size: 8.5, font: bold, color: GREY });
      drawRight('Amount', x + cw - 6, y - 11.5, { size: 8.5, font: bold, color: GREY });
      rows.forEach((p, i) => {
        const ry = y - rowH * (i + 2);
        draw(String(p.no), x + 6, ry + 4.5, { size: 9 });
        draw(date(p.dueDate), x + 36, ry + 4.5, { size: 9 });
        drawRight(money(p.amount), x + cw - 6, ry + 4.5, { size: 9, font: bold });
        page.drawLine({ start: { x, y: ry }, end: { x: x + cw, y: ry }, thickness: 0.4, color: LINE });
      });
    }
    y -= rowH * (take + 1) + 6;
    start += take;
    if (start < perCol) newPage();
  }
  paragraph(`Total: ${money(a.totalRepayable)} in ${n} payment${n === 1 ? '' : 's'}. Pay at our office or by the method agreed with us, and keep your receipts.`, { size: 9, color: GREY });

  // ---------- 5. key terms ----------
  heading(5, 'Key terms', 30);
  AGREEMENT_TERMS.forEach((term, i) => {
    const lines = wrap(term, W - 18, 9.5);
    ensure(lines.length * 13.5 + 4);
    draw(`${i + 1}.`, M, y - 9.5, { size: 9.5, font: bold, color: NAVY });
    lines.forEach((line, j) => draw(line, M + 18, y - 9.5 - j * 13.5, { size: 9.5 }));
    y -= lines.length * 13.5 + 5;
  });
  const help = [a.lender.phone && `call ${a.lender.phone}`, a.lender.address && `visit us at ${a.lender.address}`].filter(Boolean).join(' or ');
  if (help) {
    const lines = wrap(`Questions or complaints: ${help}.`, W - 18, 9.5);
    ensure(lines.length * 13.5 + 4);
    draw(`${AGREEMENT_TERMS.length + 1}.`, M, y - 9.5, { size: 9.5, font: bold, color: NAVY });
    lines.forEach((line, j) => draw(line, M + 18, y - 9.5 - j * 13.5, { size: 9.5 }));
    y -= lines.length * 13.5 + 5;
  }

  // ---------- signatures ----------
  const declaration = wrap(BORROWER_DECLARATION, W - 24, 9.5);
  ensure(declaration.length * 13.5 + 24 + 170);
  y -= 10;
  const boxH = declaration.length * 13.5 + 30;
  page.drawRectangle({ x: M, y: y - boxH, width: W, height: boxH, color: TINT });
  draw("BORROWER'S DECLARATION", M + 12, y - 15, { size: 8.5, font: bold, color: MUTED });
  declaration.forEach((line, i) => draw(line, M + 12, y - 31 - i * 13.5, { size: 9.5 }));
  y -= boxH + 26;

  const signers: [string, string][] = [['Borrower', r.fullName], ['For the lender', a.lender.name], ['Witness', '']];
  const sw = (W - 2 * 18) / 3;
  signers.forEach(([role, name], i) => {
    const x = M + i * (sw + 18);
    draw(role.toUpperCase(), x, y, { size: 8.5, font: bold, color: MUTED });
    const lines: [string, string][] = [['Signature', ''], ['Name', name], ['Date', '']];
    lines.forEach(([label, value], j) => {
      const ly = y - 34 - j * 34;
      page.drawLine({ start: { x, y: ly }, end: { x: x + sw, y: ly }, thickness: 0.7, color: GREY });
      draw(label, x, ly - 10, { size: 7.5, color: MUTED });
      if (value) {
        // Names are printed whole: smaller type for a long one, and only a very long one is cut.
        let size = 9;
        while (size > 6.5 && width(value, size) > sw) size -= 0.5;
        const fitted = width(value, size) <= sw ? value : `${wrap(value, sw - 8, size)[0] ?? ''}…`;
        draw(fitted, x, ly + 4, { size });
      }
    });
  });
  y -= 34 * 3 + 20;

  // ---------- footer on every page ----------
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 14 }, end: { x: M + W, y: M + 14 }, thickness: 0.5, color: LINE });
    p.drawText(clean(`${a.number} · ${a.lender.name} · Page ${i + 1} of ${pages.length}`), { x: M, y: M, size: 8, font: regular, color: MUTED });
    const initials = "Borrower's initials: ________";
    p.drawText(initials, { x: M + W - regular.widthOfTextAtSize(initials, 8), y: M, size: 8, font: regular, color: MUTED });
  });

  const bytes = await doc.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

