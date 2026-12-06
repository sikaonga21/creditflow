// Reads the CreditFlow Excel workbook (decrypting it when password-protected) and turns
// every register and report into typed data. Values are the results Excel calculated when
// the file was last saved, so the website always agrees with the workbook.
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import officeCrypto from 'officecrypto-tool';
import * as XLSX from 'xlsx';
import * as blob from './blob.ts';
import type {
  Application, ArrearsLists, Assessment, Breakdown, CashTransaction, CheckResult, CollateralItem,
  CollateralRule, Customer, ForecastPeriod, Kpi, Lists, Loan, MonthlyPoint, MonthlyStatement,
  Portfolio, Product, ProvisionBucket, Repayment, ScheduleLine, Settings, StatementLine, WorkbookData,
} from '../shared/types.ts';

type Cell = string | number | boolean | null;
type Row = Cell[];

export class WorkbookError extends Error {}

// ---------- cell helpers ----------

const str = (v: Cell | undefined): string =>
  v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : String(v);

const num = (v: Cell | undefined): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
  return null;
};

const num0 = (v: Cell | undefined): number => num(v) ?? 0;

/** Excel serial date (1900 system) to YYYY-MM-DD. */
export const serialToISO = (serial: number): string =>
  new Date(Math.round((serial - 25569) * 86_400_000)).toISOString().slice(0, 10);

const date = (v: Cell | undefined): string | null => {
  const n = num(v);
  return n !== null && n > 1000 ? serialToISO(n) : null;
};

/** Zambian numbers typed into Excel as numbers lose their leading 0 (975866234 -> 0975866234). */
const phone = (v: Cell | undefined): string => {
  if (typeof v === 'number') {
    const s = String(Math.round(v));
    return s.length === 9 ? `0${s}` : s;
  }
  return str(v);
};

const normalise = (s: Cell | undefined): string =>
  str(s).toLowerCase().replace(/\*/g, '').replace(/\s+/g, ' ').trim();

const isUpperLabel = (v: Cell | undefined): v is string =>
  typeof v === 'string' && /[A-Z]/.test(v) && v === v.toUpperCase();

function sheetRows(wb: XLSX.WorkBook, name: string): Row[] {
  const ws = wb.Sheets[name];
  if (!ws) throw new WorkbookError(`The workbook has no sheet named "${name}".`);
  return XLSX.utils.sheet_to_json<Row>(ws, { header: 1, raw: true, defval: null, blankrows: true });
}

// ---------- registers (one row per record, headings on a fixed row) ----------

interface Register {
  rows: Row[];
  col: (heading: string) => number;
}

function register(wb: XLSX.WorkBook, sheet: string, firstHeading: string): Register {
  const all = sheetRows(wb, sheet);
  const h = all.findIndex((r, i) => i < 12 && normalise(r[0]) === normalise(firstHeading));
  if (h < 0) throw new WorkbookError(`Could not find the "${firstHeading}" heading on the ${sheet} sheet.`);
  const headings = all[h].map(normalise);
  const missing = new Set<string>();
  return {
    rows: all.slice(h + 1),
    col: (heading) => {
      const i = headings.indexOf(normalise(heading));
      if (i < 0 && !missing.has(heading)) {
        missing.add(heading);
        console.warn(`[workbook] ${sheet}: column "${heading}" not found`);
      }
      return i;
    },
  };
}

/** Builds a row reader bound to column headings, so moved columns don't break the site. */
function reader(reg: Register) {
  const cache = new Map<string, number>();
  const idx = (h: string) => {
    if (!cache.has(h)) cache.set(h, reg.col(h));
    return cache.get(h)!;
  };
  return (row: Row) => ({
    s: (h: string) => str(idx(h) < 0 ? null : row[idx(h)]),
    n: (h: string) => num(idx(h) < 0 ? null : row[idx(h)]),
    n0: (h: string) => num0(idx(h) < 0 ? null : row[idx(h)]),
    d: (h: string) => date(idx(h) < 0 ? null : row[idx(h)]),
    p: (h: string) => phone(idx(h) < 0 ? null : row[idx(h)]),
  });
}

function readCustomers(wb: XLSX.WorkBook): Customer[] {
  const reg = register(wb, 'Customers', 'Customer ID');
  const r = reader(reg);
  return reg.rows.map(r).filter((x) => x.s('Customer ID') !== '').map((x) => ({
    id: x.s('Customer ID'),
    registrationDate: x.d('Registration date'),
    type: x.s('Customer type'),
    name: x.s('Full name / Business name'),
    idType: x.s('ID type'),
    idNumber: x.s('ID number (NRC / Reg)'),
    mobile: x.p('Mobile number'),
    altPhone: x.p('Alternative phone'),
    gender: x.s('Gender'),
    dateOfBirth: x.d('Date of birth'),
    address: x.s('Residential / business address'),
    town: x.s('Town'),
    occupation: x.s('Occupation / business activity'),
    sector: x.s('Sector'),
    monthlyIncome: x.n('Monthly income (ZMW)'),
    nextOfKin: x.s('Next of kin'),
    nextOfKinPhone: x.p('Next of kin phone'),
    kycVerified: x.s('KYC verified?'),
    dataConsent: x.s('Data consent signed?'),
    status: x.s('Status'),
    recordCheck: x.s('Record check'),
    loansTaken: x.n0('Loans taken'),
    totalBorrowed: x.n0('Total borrowed'),
    outstandingBalance: x.n0('Outstanding balance'),
    arrears: x.n0('Arrears'),
  }));
}

function readApplications(wb: XLSX.WorkBook): Application[] {
  const reg = register(wb, 'Applications', 'Application ID');
  const r = reader(reg);
  return reg.rows.map(r).filter((x) => x.s('Application ID') !== '').map((x) => ({
    id: x.s('Application ID'),
    date: x.d('Application date'),
    customerId: x.s('Customer ID'),
    customerName: x.s('Customer name'),
    productCode: x.s('Product code'),
    amount: x.n0('Amount requested (ZMW)'),
    purpose: x.s('Loan purpose'),
    frequency: x.s('Repayment frequency'),
    officer: x.s('Loan officer'),
    termDays: x.n('Term (days)'),
    rate: x.n('Rate for term'),
    interest: x.n('Interest (ZMW)'),
    fee: x.n('Processing fee'),
    totalRepayable: x.n('Total repayable'),
    instalments: x.n('No. of instalments'),
    instalmentAmount: x.n('Instalment amount'),
    annualisedCost: x.n('Annualised cost (interest + fee)'),
    stage: x.s('Stage'),
    recordCheck: x.s('Record check'),
  }));
}

function readAssessments(wb: XLSX.WorkBook): Assessment[] {
  const reg = register(wb, 'Assessment', 'Application ID');
  const r = reader(reg);
  return reg.rows.map(r).filter((x) => x.s('Application ID') !== '').map((x) => ({
    applicationId: x.s('Application ID'),
    customer: x.s('Customer'),
    amount: x.n('Amount requested'),
    totalRepayable: x.n('Total repayable'),
    monthlyIncome: x.n('Monthly income (verified)'),
    monthlyCosts: x.n('Monthly living / business costs'),
    otherDebt: x.n('Other debt repayments per month'),
    scoreCharacter: x.n('Character & references (1-5)'),
    scoreIncome: x.n('Income stability (1-5)'),
    scoreHistory: x.n('Repayment history (1-5, new = 3)'),
    scoreCollateral: x.n('Collateral quality & saleability (1-5)'),
    verified: x.s('Ownership & identity verified?'),
    comments: x.s('Officer comments'),
    disposableIncome: x.n('Disposable income / month'),
    repaymentBurden: x.n('Repayment burden'),
    collateralItems: x.n('Collateral items'),
    marketValue: x.n('Market value'),
    forcedSaleValue: x.n('Forced-sale value'),
    maxEligibleLoan: x.n('Maximum eligible loan'),
    ltvMarket: x.n('LTV on market value'),
    ltvFsv: x.n('LTV on forced-sale value'),
    creditScore: x.n('Weighted credit score'),
    riskGrade: x.s('Risk grade'),
    recommendation: x.s('System recommendation'),
    declineReasons: x.s('Decline reasons'),
    decision: x.s('DECISION'),
    decidedBy: x.s('Decided by'),
    decisionDate: x.d('Decision date'),
    overrideReason: x.s('Override reason (if against system)'),
    decisionCheck: x.s('Decision check'),
  }));
}

function readCollateral(wb: XLSX.WorkBook): CollateralItem[] {
  const reg = register(wb, 'Collateral', 'Collateral ID');
  const r = reader(reg);
  return reg.rows.map(r).filter((x) => x.s('Collateral ID') !== '').map((x) => ({
    id: x.s('Collateral ID'),
    applicationId: x.s('Application ID'),
    customer: x.s('Customer'),
    type: x.s('Collateral type'),
    description: x.s('Description'),
    serial: x.s('Serial / registration / title no.'),
    ownershipEvidence: x.s('Ownership evidence'),
    condition: x.s('Condition'),
    valuationDate: x.d('Valuation date'),
    valuedBy: x.s('Valued by'),
    marketValue: x.n('Market value (ZMW)'),
    forcedSaleValue: x.n('Forced-sale value'),
    maxLtv: x.n('Max LTV'),
    maxLoan: x.n('Max loan supported'),
    custodyDate: x.d('Date received into custody'),
    storageLocation: x.s('Storage location / tag'),
    registryRef: x.s('Registry (PACRA) ref'),
    loanId: x.s('Loan ID'),
    status: x.s('Collateral status'),
    releaseDate: x.d('Release date'),
    releasedTo: x.s('Released to (name & ID)'),
    releasedBy: x.s('Released by'),
    enforcementNoticeDate: x.d('Enforcement notice date'),
    saleDate: x.d('Sale date'),
    recordCheck: x.s('Record check'),
  }));
}

function readLoans(wb: XLSX.WorkBook): Loan[] {
  const reg = register(wb, 'Loans', 'Loan ID');
  const r = reader(reg);
  return reg.rows.map(r).filter((x) => x.s('Loan ID') !== '').map((x) => ({
    id: x.s('Loan ID'),
    applicationId: x.s('Application ID'),
    agreementDate: x.d('Agreement signed date'),
    signedCopyGiven: x.s('Signed copy given to borrower?'),
    disbursementDate: x.d('Disbursement date'),
    disbursementMethod: x.s('Disbursement method'),
    reference: x.s('Transaction / voucher ref'),
    disbursedBy: x.s('Disbursed by'),
    agreementNo: x.s('Agreement no.'),
    customerId: x.s('Customer ID'),
    customerName: x.s('Customer name'),
    product: x.s('Product'),
    termDays: x.n('Term (days)'),
    rate: x.n('Rate'),
    frequency: x.s('Frequency'),
    principal: x.n0('Principal'),
    interest: x.n0('Interest charged'),
    fee: x.n0('Fee'),
    totalRepayable: x.n0('Total repayable'),
    netCashOut: x.n0('Net cash paid out'),
    maturityDate: x.d('Maturity date'),
    instalments: x.n('Instal-ments'),
    instalmentAmount: x.n('Instalment'),
    interestCollected: x.n0('Interest collected'),
    principalCollected: x.n0('Principal collected'),
    interestWaived: x.n0('Interest waived'),
    principalWrittenOff: x.n0('Principal written off'),
    interestWrittenOff: x.n0('Interest written off'),
    totalCredits: x.n0('Total credits'),
    outstanding: x.n0('OUTSTANDING BALANCE'),
    principalOutstanding: x.n0('Principal outstanding'),
    interestOutstanding: x.n0('Interest outstanding'),
    instalmentsPastDue: x.n0('Instalments past due'),
    amountPastDue: x.n0('Amount past due date'),
    arrears: x.n0('ARREARS'),
    oldestUnpaidDueDate: x.d('Oldest unpaid due date'),
    daysOverdue: x.n0('Days overdue'),
    status: x.s('LOAN STATUS'),
    ageingBucket: x.s('Ageing bucket'),
    daysToMaturity: x.n('Days to maturity'),
    dateClosed: x.d('Date closed'),
    collateralFsv: x.n('Collateral forced-sale value'),
    ltvAtDisbursement: x.n('LTV at disbursement'),
    exposureToFsv: x.n('Current exposure / FSV'),
    mainCollateralType: x.s('Main collateral type'),
    sector: x.s('Sector'),
    officer: x.s('Officer'),
    lossProvision: x.n0('Loss provision'),
    disbursementCheck: x.s('Disbursement check'),
  }));
}

function readSchedule(wb: XLSX.WorkBook): ScheduleLine[] {
  const reg = register(wb, 'Schedule', 'Line');
  const r = reader(reg);
  return reg.rows.map(r).filter((x) => x.s('Loan ID') !== '').map((x) => ({
    loanId: x.s('Loan ID'),
    customer: x.s('Customer'),
    instalmentNo: x.n0('Instalment no.'),
    of: x.n0('Of'),
    dueDate: x.d('Due date'),
    cumulativeDue: x.n0('Cumulative due'),
    amountDue: x.n0('Amount due'),
    interest: x.n0('of which interest'),
    principal: x.n0('of which principal'),
    paid: x.n0('Paid / credited'),
    unpaid: x.n0('Unpaid'),
    status: x.s('Status'),
  }));
}

function readRepayments(wb: XLSX.WorkBook): Repayment[] {
  const reg = register(wb, 'Repayments', 'Receipt no.');
  const r = reader(reg);
  return reg.rows.map(r)
    .filter((x) => x.s('Loan ID') !== '' || x.n('Amount (ZMW)') !== null)
    .map((x) => ({
      receiptNo: x.s('Receipt no.'),
      date: x.d('Date'),
      loanId: x.s('Loan ID'),
      entryType: x.s('Entry type'),
      amount: x.n0('Amount (ZMW)'),
      method: x.s('Payment method'),
      reference: x.s('Transaction reference'),
      receivedBy: x.s('Received / approved by'),
      notes: x.s('Notes'),
      customer: x.s('Customer'),
      isCash: x.n('Cash? (1=yes)') === 1,
      toInterest: x.n0('To interest'),
      toPrincipal: x.n0('To principal'),
      excess: x.n0('Excess (unapplied)'),
      balanceAfter: x.n('Loan balance after'),
      entryCheck: x.s('Entry check'),
    }));
}

function readTransactions(wb: XLSX.WorkBook): CashTransaction[] {
  const reg = register(wb, 'Transactions', 'Voucher no.');
  const r = reader(reg);
  return reg.rows.map(r)
    .filter((x) => x.s('Category') !== '' || x.n('Amount (ZMW)') !== null)
    .map((x) => ({
      voucherNo: x.s('Voucher no.'),
      date: x.d('Date'),
      category: x.s('Category'),
      description: x.s('Description'),
      amount: x.n0('Amount (ZMW)'),
      method: x.s('Payment method'),
      reference: x.s('Reference'),
      relatedLoan: x.s('Related loan (optional)'),
      approvedBy: x.s('Approved by'),
      class: x.s('Class'),
      cashEffect: x.n0('Cash effect (+ in / - out)'),
      entryCheck: x.s('Entry check'),
    }));
}

// ---------- settings & lists ----------

function readSettings(wb: XLSX.WorkBook): Settings {
  const rows = sheetRows(wb, 'Settings');
  const value = (labelStart: string): Cell => {
    const row = rows.find((r) => normalise(r[0]).startsWith(normalise(labelStart)));
    return row ? row[1] : null;
  };
  const tableAfter = (heading: string) => {
    const i = rows.findIndex((r) => normalise(r[0]) === normalise(heading));
    if (i < 0) return [];
    const out: Row[] = [];
    for (const r of rows.slice(i + 1)) {
      if (str(r[0]) === '' || (num(r[1]) === null && num(r[2]) === null)) break;
      out.push(r);
    }
    return out;
  };

  const products: Product[] = tableAfter('Product code')
    .filter((r) => num(r[2]) !== null)
    .map((r) => ({
      code: str(r[0]), name: str(r[1]), termDays: num0(r[2]), rate: num0(r[3]),
      annualised: num(r[4]) ?? (num0(r[3]) * 365) / Math.max(1, num0(r[2])),
    }));
  const collateralRules: CollateralRule[] = tableAfter('Collateral type')
    .map((r) => ({ type: str(r[0]), haircut: num0(r[1]), maxLtv: num0(r[2]) }));
  const provisionBuckets: ProvisionBucket[] = tableAfter('Days-overdue bucket')
    .map((r) => ({ bucket: str(r[0]), fromDays: num0(r[1]), rate: num0(r[2]) }));

  const catStart = rows.findIndex((r) => normalise(r[6]) === 'cash book category');
  const cashCategories: Settings['cashCategories'] = [];
  if (catStart >= 0) {
    for (const r of rows.slice(catStart + 1)) {
      if (str(r[6]) === '') break;
      cashCategories.push({ category: str(r[6]), class: str(r[7]) });
    }
  }

  // "Nyumba Yanga, John Soko 466, 0771168078" -> address + phone
  const parts = str(value('Address & phone')).split(',').map((s) => s.trim()).filter(Boolean);
  const last = parts.at(-1) ?? '';
  const hasPhone = /^\+?[\d\s-]{7,}$/.test(last);

  return {
    businessName: str(value('Business name')) || 'CreditFlow Financial Services',
    address: (hasPhone ? parts.slice(0, -1) : parts).join(', '),
    phone: hasPhone ? last : '',
    licenceNumber: str(value('Lending licence number')),
    reportDate: date(value('REPORT DATE (calculated)')),
    openingCash: num0(value('Opening cash & bank balance')),
    firstReportMonth: date(value('First month of 12-month reports')),
    processingFeeRate: num0(value('Processing fee (% of principal)')),
    maxRepaymentBurden: num0(value('Max repayment / disposable income')),
    minApproveScore: num0(value('Minimum credit score to approve')),
    referScore: num0(value('Score below which to Refer')),
    defaultDays: num0(value("Days overdue before 'Default'")),
    maturingSoonDays: num0(value("'Maturing soon' window")),
    annualRateThreshold: num0(value('Annual rate reference threshold')),
    products,
    collateralRules,
    provisionBuckets,
    cashCategories,
  };
}

function readLists(wb: XLSX.WorkBook): Lists {
  const rows = sheetRows(wb, 'Lists');
  const h = rows.findIndex((r) => str(r[0]) === 'CustType');
  const headings = h >= 0 ? rows[h].map(str) : [];
  const column = (name: string): string[] => {
    const c = headings.indexOf(name);
    if (c < 0) return [];
    return rows.slice(h + 1).map((r) => str(r[c])).filter((v) => v !== '');
  };
  return {
    customerTypes: column('CustType'),
    idTypes: column('IDType'),
    genders: column('Gender'),
    sectors: column('Sector'),
    customerStatuses: column('CustStatus'),
    frequencies: column('Freq'),
    officers: column('Officer'),
    decisions: column('Decision'),
    paymentMethods: column('Method'),
    receiptTypes: column('RType'),
    ownershipDocs: column('Doc'),
    conditions: column('Cond'),
  };
}

// ---------- dashboard & reports ----------

function readDashboard(wb: XLSX.WorkBook): { attention: string; kpis: Kpi[]; monthly: MonthlyPoint[] } {
  const rows = sheetRows(wb, 'Dashboard');
  const attention = rows.slice(0, 6).map((r) => str(r[0])).find((s) => /check|attention/i.test(s)) ?? '';

  const kpis: Kpi[] = [];
  rows.forEach((r, i) => {
    for (let c = 0; c < 16; c++) {
      const label = r[c];
      const v = num(rows[i + 1]?.[c]);
      if (isUpperLabel(label) && v !== null) {
        const format: Kpi['format'] = /PAR|RATE/.test(label) ? 'percent'
          : /LOANS|MATURING|AWAITING|RELEASE/.test(label) ? 'count' : 'money';
        kpis.push({ label, value: v, format });
      }
    }
  });

  // Chart data block: R = month, S..W = series, X = label
  const monthly: MonthlyPoint[] = [];
  const start = rows.findIndex((r) => normalise(r[17]) === 'chart data');
  if (start >= 0) {
    for (const r of rows.slice(start + 1)) {
      const m = date(r[17]);
      if (!m) break;
      monthly.push({
        month: m, label: str(r[23]), disbursed: num0(r[18]), repaymentsReceived: num0(r[19]),
        revenue: num0(r[20]), netProfit: num0(r[21]), closingCash: num0(r[22]),
      });
    }
  }
  return { attention, kpis, monthly };
}

function readMonthlyStatement(wb: XLSX.WorkBook, sheet: string): { statement: MonthlyStatement; rows: Row[]; end: number } {
  const rows = sheetRows(wb, sheet);
  const h = rows.findIndex((r) => num(r[1]) !== null && normalise(r[13]) === '12-month total');
  if (h < 0) throw new WorkbookError(`Could not find the month headings on the ${sheet} sheet.`);
  const months = rows[h].slice(1, 13).map((v) => date(v) ?? '');
  const lines: StatementLine[] = [];
  const extras: { label: string; value: number }[] = [];
  let end = rows.length;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i];
    const label = str(r[0]);
    if (!label) continue;
    if (/^collections forecast/i.test(label)) { end = i; break; }
    const vals = r.slice(1, 13).map(num);
    const total = num(r[13]);
    if (vals.every((v) => v === null) && total === null) {
      lines.push({ label, kind: 'section', values: [], total: null });
    } else if (vals.every((v) => v !== null)) {
      lines.push({ label, kind: isUpperLabel(label) ? 'total' : 'line', values: vals as number[], total });
    } else if (vals[0] !== null) {
      extras.push({ label, value: vals[0] });
    }
  }
  // Drop a trailing section heading that only introduced the extras ("Current position").
  while (lines.length && lines.at(-1)!.kind === 'section') lines.pop();
  return { statement: { months, lines, extras }, rows, end };
}

function readForecast(rows: Row[], from: number): ForecastPeriod[] {
  const h = rows.findIndex((r, i) => i >= from && normalise(r[0]) === 'period');
  if (h < 0) return [];
  const out: ForecastPeriod[] = [];
  for (const r of rows.slice(h + 1)) {
    if (!str(r[0])) break;
    out.push({ period: str(r[0]), from: date(r[1]), to: date(r[2]), expected: num0(r[3]) });
  }
  return out;
}

function readPortfolio(wb: XLSX.WorkBook): Portfolio {
  const rows = sheetRows(wb, 'Portfolio');
  const ratios: Portfolio['ratios'] = [];
  const breakdowns: Breakdown[] = [];
  const isTitle = (r: Row) => isUpperLabel(r[0]) && r.slice(1).every((v) => v === null || v === '');
  let i = rows.findIndex((r) => normalise(r[0]) === 'key ratios') + 1;
  for (; i > 0 && i < rows.length && !isTitle(rows[i]); i++) {
    const v = num(rows[i][1]);
    if (str(rows[i][0]) && v !== null) ratios.push({ label: str(rows[i][0]), value: v });
  }
  while (i > 0 && i < rows.length) {
    if (!isTitle(rows[i])) { i++; continue; }
    const title = str(rows[i][0]);
    const header = rows[i + 1] ?? [];
    const columns = header.map(str).filter((s, k) => s !== '' || k === 0);
    const width = columns.length;
    const data: Breakdown['rows'] = [];
    let j = i + 2;
    for (; j < rows.length && !isTitle(rows[j]); j++) {
      const r = rows[j];
      if (!str(r[0])) continue; // spare formula rows with no category
      data.push(r.slice(0, width).map((v) => (typeof v === 'string' ? v.trim() : typeof v === 'boolean' ? String(v) : v)));
    }
    breakdowns.push({ title, columns, rows: data });
    i = j;
  }
  return { ratios, breakdowns };
}

function readChecks(wb: XLSX.WorkBook): CheckResult[] {
  const rows = sheetRows(wb, 'Checks');
  return rows.filter((r) => num(r[0]) !== null && str(r[1]) !== '').map((r) => ({
    no: num0(r[0]), check: str(r[1]), count: num0(r[2]), result: str(r[3]), whereToFix: str(r[4]),
  }));
}

function readArrears(wb: XLSX.WorkBook): ArrearsLists {
  const rows = sheetRows(wb, 'Arrears');
  const section = (prefix: string) => {
    const t = rows.findIndex((r) => str(r[0]).startsWith(prefix));
    if (t < 0) return [];
    const headings = (rows[t + 1] ?? []).map(str);
    const out: Record<string, string | number | null>[] = [];
    for (const r of rows.slice(t + 2)) {
      if (!str(r[0]) || /^[A-Z]\. /.test(str(r[0]))) break;
      const rec: Record<string, string | number | null> = {};
      headings.forEach((h, k) => {
        if (!h) return;
        rec[h] = /maturity|date/i.test(h) ? date(r[k]) : /phone/i.test(h) ? phone(r[k]) : (typeof r[k] === 'string' ? str(r[k]) : num(r[k]));
      });
      out.push(rec);
    }
    return out;
  };
  return { overdue: section('A. '), maturing: section('B. '), release: section('C. ') };
}

// ---------- loading & caching ----------

function parse(wb: XLSX.WorkBook, source: WorkbookData['source']): WorkbookData {
  const dash = readDashboard(wb);
  const cash = readMonthlyStatement(wb, 'Cash_Flow');
  return {
    source,
    attention: dash.attention,
    settings: readSettings(wb),
    lists: readLists(wb),
    kpis: dash.kpis,
    monthly: dash.monthly,
    customers: readCustomers(wb),
    applications: readApplications(wb),
    assessments: readAssessments(wb),
    collateral: readCollateral(wb),
    loans: readLoans(wb),
    schedule: readSchedule(wb),
    repayments: readRepayments(wb),
    transactions: readTransactions(wb),
    cashFlow: cash.statement,
    forecast: readForecast(cash.rows, cash.end),
    profitAndLoss: readMonthlyStatement(wb, 'Profitability').statement,
    portfolio: readPortfolio(wb),
    checks: readChecks(wb),
    arrears: readArrears(wb),
  };
}

/** Decrypts (when password-protected) and reads a workbook file. */
async function parseFile(file: Buffer, source: WorkbookData['source']): Promise<WorkbookData> {
  let buf = file;
  let encrypted: boolean;
  try {
    encrypted = officeCrypto.isEncrypted(buf);
  } catch {
    throw new WorkbookError('This file could not be read as the CreditFlow workbook.');
  }
  if (encrypted) {
    const password = process.env.CF_XLSX_PASSWORD;
    if (!password) throw new WorkbookError('The workbook is password-protected. Set CF_XLSX_PASSWORD (in .env, or in the Vercel project settings).');
    try {
      buf = await officeCrypto.decrypt(buf, { password });
    } catch {
      throw new WorkbookError('The workbook password (CF_XLSX_PASSWORD) is not correct.');
    }
  }
  try {
    const wb = XLSX.read(buf, { type: 'buffer', cellDates: false, cellFormula: false, cellHTML: false, cellStyles: false });
    return parse(wb, source);
  } catch (e) {
    if (e instanceof WorkbookError) throw e;
    throw new WorkbookError('This file could not be read as the CreditFlow workbook.');
  }
}

const logLoaded = (data: WorkbookData, started: number) =>
  console.log(`[workbook] loaded ${data.source.fileName} in ${Date.now() - started} ms: ` +
    `${data.customers.length} customers, ${data.applications.length} applications, ${data.loans.length} loans`);

// ---------- on a server or PC: read the file Excel saves ----------

export function workbookPath(): string {
  const p = process.env.CF_XLSX_PATH || 'CreditFlow Financial Services - System (1).xlsx';
  return path.resolve(process.cwd(), p);
}

async function load(file: string, mtime: Date): Promise<WorkbookData> {
  let buf: Buffer;
  try {
    buf = await readFile(file);
  } catch (e) {
    throw new WorkbookError(`Could not open the workbook (${(e as NodeJS.ErrnoException).code ?? 'read error'}). Check CF_XLSX_PATH in .env.`);
  }
  return parseFile(buf, { fileName: path.basename(file), modifiedAt: mtime.toISOString(), loadedAt: new Date().toISOString() });
}

let cached: { mtimeMs: number; data: WorkbookData } | null = null;
let pending: { mtimeMs: number; promise: Promise<WorkbookData> } | null = null;

/** Returns the parsed workbook, re-reading it whenever the file on disk has changed. */
async function diskWorkbook(force: boolean): Promise<WorkbookData> {
  const file = workbookPath();
  let info;
  try {
    info = await stat(file);
  } catch {
    throw new WorkbookError(`Workbook not found at ${file}. Check CF_XLSX_PATH in .env.`);
  }
  if (!force && cached && cached.mtimeMs === info.mtimeMs) return cached.data;
  if (pending && pending.mtimeMs === info.mtimeMs) return pending.promise;
  const started = Date.now();
  const promise = load(file, info.mtime).then((data) => {
    cached = { mtimeMs: info.mtimeMs, data };
    logLoaded(data, started);
    return data;
  }).finally(() => { pending = null; });
  pending = { mtimeMs: info.mtimeMs, promise };
  return promise;
}

// ---------- on Vercel: staff upload the workbook in the admin panel ----------
// The last upload is kept as workbook/current.xlsx, and what the site reads from it as
// workbook/current.json, so pages don't wait for the slow decrypt on every cold start.

const CURRENT_XLSX = 'workbook/current.xlsx';
const CURRENT_JSON = 'workbook/current.json';
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
/** Uploads land here first (see /api/admin/workbook/upload) and are deleted after a day. */
export const WORKBOOK_UPLOAD = /^workbook\/incoming\/[\w-]+\.xlsx$/;
/** After each deploy the stored file is read again, in case the reading code changed. */
const BUILD = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || 'local';
/** How long an instance trusts its copy before asking the store whether there is a newer one. */
const RECHECK_MS = 15_000;
/** Only staff see this (visitors get a general message), so it says exactly which file to pick. */
const NO_WORKBOOK = 'The site does not have the loan workbook yet. Click "Upload workbook" and choose the office\'s '
  + `CreditFlow Excel file ("${path.win32.basename(process.env.CF_XLSX_PATH || 'CreditFlow Financial Services - System (1).xlsx')}"). `
  + 'This is needed only once: the file stays saved, and after that staff just sign in.';

interface Stored { build: string; data: WorkbookData }

let blobCache: { etag: string; data: WorkbookData; checkedAt: number } | null = null;
let blobPending: Promise<WorkbookData> | null = null;

async function save(data: WorkbookData): Promise<WorkbookData> {
  const etag = await blob.writeJson(CURRENT_JSON, { build: BUILD, data } satisfies Stored);
  blobCache = { etag, data, checkedAt: Date.now() };
  return data;
}

/** Reads workbook/current.xlsx again (after a deploy, or when staff press Reload). */
async function reparse(source: Pick<WorkbookData['source'], 'fileName' | 'modifiedAt'>): Promise<WorkbookData> {
  const started = Date.now();
  const file = await blob.readBytes(CURRENT_XLSX);
  if (!file) throw new WorkbookError(NO_WORKBOOK);
  const data = await parseFile(file, { ...source, loadedAt: new Date().toISOString() });
  logLoaded(data, started);
  return save(data);
}

async function blobWorkbook(force: boolean): Promise<WorkbookData> {
  if (!force && blobCache && Date.now() - blobCache.checkedAt < RECHECK_MS) return blobCache.data;
  if (blobPending) return blobPending;
  blobPending = (async () => {
    if (force) {
      const stored = blobCache?.data.source ?? (await blob.readJson<Stored>(CURRENT_JSON))?.data.source;
      if (!stored) throw new WorkbookError(NO_WORKBOOK);
      return reparse(stored);
    }
    const r = await blob.readJsonIfChanged<Stored>(CURRENT_JSON, blobCache?.etag);
    if (r === null) throw new WorkbookError(NO_WORKBOOK);
    if (!r.changed && blobCache) {
      blobCache.checkedAt = Date.now();
      return blobCache.data;
    }
    if (!r.changed) throw new WorkbookError(NO_WORKBOOK);
    if (r.value.build !== BUILD) return reparse(r.value.data.source);
    blobCache = { etag: r.etag, data: r.value.data, checkedAt: Date.now() };
    return r.value.data;
  })().finally(() => { blobPending = null; });
  return blobPending;
}

/**
 * Makes an uploaded file the current workbook. It is checked first (password, sheets),
 * so a wrong file never replaces the good one.
 */
export async function importWorkbook(pathname: string, fileName: string, modifiedAt: string): Promise<WorkbookData> {
  if (!WORKBOOK_UPLOAD.test(pathname)) throw new WorkbookError('Invalid upload.');
  const started = Date.now();
  const file = await blob.readBytes(pathname);
  if (!file) throw new WorkbookError('The uploaded file was not found. Please upload it again.');
  let data: WorkbookData;
  try {
    data = await parseFile(file, { fileName, modifiedAt, loadedAt: new Date().toISOString() });
  } catch (e) {
    await blob.remove([pathname]).catch(() => undefined);
    throw e;
  }
  await blob.move(pathname, CURRENT_XLSX, XLSX_TYPE);
  logLoaded(data, started);
  return save(data);
}

// ---------- either ----------

export const workbookUploads = (): boolean => blob.blobEnabled();

/** The parsed workbook. `force` reads the file again even if it has not changed. */
export function getWorkbook(force = false): Promise<WorkbookData> {
  if (blob.blobEnabled()) return blobWorkbook(force);
  if (blob.blobMissing()) return Promise.reject(new WorkbookError(blob.blobMissingMessage()));
  return diskWorkbook(force);
}

/** Where the workbook comes from, for the startup message. */
export const workbookSource = (): string => (blob.blobEnabled() ? 'uploaded in the admin panel (Vercel Blob)' : workbookPath());
