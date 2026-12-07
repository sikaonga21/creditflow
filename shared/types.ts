// Shapes of the data read from the CreditFlow Excel workbook.
// Dates are ISO strings (YYYY-MM-DD). Rates and ratios are fractions (0.22 = 22%).

import type { DocumentKind } from './application.ts';

export type ISODate = string;

export interface Customer {
  id: string;
  registrationDate: ISODate | null;
  type: string;
  name: string;
  idType: string;
  idNumber: string;
  mobile: string;
  altPhone: string;
  gender: string;
  dateOfBirth: ISODate | null;
  address: string;
  town: string;
  occupation: string;
  sector: string;
  monthlyIncome: number | null;
  nextOfKin: string;
  nextOfKinPhone: string;
  kycVerified: string;
  dataConsent: string;
  status: string;
  recordCheck: string;
  loansTaken: number;
  totalBorrowed: number;
  outstandingBalance: number;
  arrears: number;
}

export interface Application {
  id: string;
  date: ISODate | null;
  customerId: string;
  customerName: string;
  productCode: string;
  amount: number;
  purpose: string;
  frequency: string;
  officer: string;
  termDays: number | null;
  rate: number | null;
  interest: number | null;
  fee: number | null;
  totalRepayable: number | null;
  instalments: number | null;
  instalmentAmount: number | null;
  annualisedCost: number | null;
  stage: string;
  recordCheck: string;
}

export interface Assessment {
  applicationId: string;
  customer: string;
  amount: number | null;
  totalRepayable: number | null;
  monthlyIncome: number | null;
  monthlyCosts: number | null;
  otherDebt: number | null;
  scoreCharacter: number | null;
  scoreIncome: number | null;
  scoreHistory: number | null;
  scoreCollateral: number | null;
  verified: string;
  comments: string;
  disposableIncome: number | null;
  repaymentBurden: number | null;
  collateralItems: number | null;
  marketValue: number | null;
  forcedSaleValue: number | null;
  maxEligibleLoan: number | null;
  ltvMarket: number | null;
  ltvFsv: number | null;
  creditScore: number | null;
  riskGrade: string;
  recommendation: string;
  declineReasons: string;
  decision: string;
  decidedBy: string;
  decisionDate: ISODate | null;
  overrideReason: string;
  decisionCheck: string;
}

export interface CollateralItem {
  id: string;
  applicationId: string;
  customer: string;
  type: string;
  description: string;
  serial: string;
  ownershipEvidence: string;
  condition: string;
  valuationDate: ISODate | null;
  valuedBy: string;
  marketValue: number | null;
  forcedSaleValue: number | null;
  maxLtv: number | null;
  maxLoan: number | null;
  custodyDate: ISODate | null;
  storageLocation: string;
  registryRef: string;
  loanId: string;
  status: string;
  releaseDate: ISODate | null;
  releasedTo: string;
  releasedBy: string;
  enforcementNoticeDate: ISODate | null;
  saleDate: ISODate | null;
  recordCheck: string;
}

export interface Loan {
  id: string;
  applicationId: string;
  agreementDate: ISODate | null;
  signedCopyGiven: string;
  disbursementDate: ISODate | null;
  disbursementMethod: string;
  reference: string;
  disbursedBy: string;
  agreementNo: string;
  customerId: string;
  customerName: string;
  product: string;
  termDays: number | null;
  rate: number | null;
  frequency: string;
  principal: number;
  interest: number;
  fee: number;
  totalRepayable: number;
  netCashOut: number;
  maturityDate: ISODate | null;
  instalments: number | null;
  instalmentAmount: number | null;
  interestCollected: number;
  principalCollected: number;
  interestWaived: number;
  principalWrittenOff: number;
  interestWrittenOff: number;
  totalCredits: number;
  outstanding: number;
  principalOutstanding: number;
  interestOutstanding: number;
  instalmentsPastDue: number;
  amountPastDue: number;
  arrears: number;
  oldestUnpaidDueDate: ISODate | null;
  daysOverdue: number;
  status: string;
  ageingBucket: string;
  daysToMaturity: number | null;
  dateClosed: ISODate | null;
  collateralFsv: number | null;
  ltvAtDisbursement: number | null;
  exposureToFsv: number | null;
  mainCollateralType: string;
  sector: string;
  officer: string;
  lossProvision: number;
  disbursementCheck: string;
}

export interface ScheduleLine {
  loanId: string;
  customer: string;
  instalmentNo: number;
  of: number;
  dueDate: ISODate | null;
  cumulativeDue: number;
  amountDue: number;
  interest: number;
  principal: number;
  paid: number;
  unpaid: number;
  status: string;
}

export interface Repayment {
  receiptNo: string;
  date: ISODate | null;
  loanId: string;
  entryType: string;
  amount: number;
  method: string;
  reference: string;
  receivedBy: string;
  notes: string;
  customer: string;
  isCash: boolean;
  toInterest: number;
  toPrincipal: number;
  excess: number;
  balanceAfter: number | null;
  entryCheck: string;
}

export interface CashTransaction {
  voucherNo: string;
  date: ISODate | null;
  category: string;
  description: string;
  amount: number;
  method: string;
  reference: string;
  relatedLoan: string;
  approvedBy: string;
  class: string;
  cashEffect: number;
  entryCheck: string;
}

export interface Product {
  code: string;
  name: string;
  termDays: number;
  rate: number;
  annualised: number;
}

export interface CollateralRule {
  type: string;
  haircut: number;
  maxLtv: number;
}

export interface ProvisionBucket {
  bucket: string;
  fromDays: number;
  rate: number;
}

export interface Settings {
  businessName: string;
  address: string;
  phone: string;
  licenceNumber: string;
  reportDate: ISODate | null;
  openingCash: number;
  firstReportMonth: ISODate | null;
  processingFeeRate: number;
  maxRepaymentBurden: number;
  minApproveScore: number;
  referScore: number;
  defaultDays: number;
  maturingSoonDays: number;
  annualRateThreshold: number;
  products: Product[];
  collateralRules: CollateralRule[];
  provisionBuckets: ProvisionBucket[];
  cashCategories: { category: string; class: string }[];
}

export interface Lists {
  customerTypes: string[];
  idTypes: string[];
  genders: string[];
  sectors: string[];
  customerStatuses: string[];
  frequencies: string[];
  officers: string[];
  decisions: string[];
  paymentMethods: string[];
  receiptTypes: string[];
  ownershipDocs: string[];
  conditions: string[];
}

export interface Kpi {
  label: string;
  value: number;
  format: 'money' | 'count' | 'percent';
}

export interface MonthlyPoint {
  month: ISODate;
  label: string;
  disbursed: number;
  repaymentsReceived: number;
  revenue: number;
  netProfit: number;
  closingCash: number;
}

export interface StatementLine {
  label: string;
  kind: 'section' | 'line' | 'total';
  values: number[];
  total: number | null;
}

export interface MonthlyStatement {
  months: ISODate[];
  lines: StatementLine[];
  extras: { label: string; value: number }[];
}

export interface ForecastPeriod {
  period: string;
  from: ISODate | null;
  to: ISODate | null;
  expected: number;
}

export interface Breakdown {
  title: string;
  columns: string[];
  rows: (string | number | null)[][];
}

export interface Portfolio {
  ratios: { label: string; value: number }[];
  breakdowns: Breakdown[];
}

export interface CheckResult {
  no: number;
  check: string;
  count: number;
  result: 'OK' | 'ERROR' | 'REVIEW' | string;
  whereToFix: string;
}

export interface ArrearsLists {
  overdue: Record<string, string | number | null>[];
  maturing: Record<string, string | number | null>[];
  release: Record<string, string | number | null>[];
}

export interface WorkbookData {
  source: { fileName: string; modifiedAt: string; loadedAt: string };
  attention: string;
  settings: Settings;
  lists: Lists;
  kpis: Kpi[];
  monthly: MonthlyPoint[];
  customers: Customer[];
  applications: Application[];
  assessments: Assessment[];
  collateral: CollateralItem[];
  loans: Loan[];
  schedule: ScheduleLine[];
  repayments: Repayment[];
  transactions: CashTransaction[];
  cashFlow: MonthlyStatement;
  forecast: ForecastPeriod[];
  profitAndLoss: MonthlyStatement;
  portfolio: Portfolio;
  checks: CheckResult[];
  arrears: ArrearsLists;
}

// ---- Public website ----

export interface PublicInfo {
  businessName: string;
  address: string;
  phone: string;
  licenceNumber: string;
  processingFeeRate: number;
  products: Product[];
  collateralRules: CollateralRule[];
  frequencies: string[];
  customerTypes: string[];
  idTypes: string[];
  sectors: string[];
  genders: string[];
  paymentMethods: string[];
  ownershipDocs: string[];
  /** True on Vercel: the browser uploads documents straight to file storage before sending the form. */
  directUploads: boolean;
}

export interface LoanRequestInput {
  customerType: string;
  fullName: string;
  idType: string;
  idNumber: string;
  mobile: string;
  email: string;
  gender: string;
  town: string;
  address: string;
  occupation: string;
  /** Company the applicant works for ("Self-employed" for own business); blank for business customers. */
  employer: string;
  sector: string;
  monthlyIncome: number | null;
  /** Exactly two people to contact if the applicant cannot be reached. */
  nextOfKin: NextOfKin[];
  productCode: string;
  amount: number;
  frequency: string;
  purpose: string;
  collateralType: string;
  collateralDescription: string;
  collateralValue: number | null;
  /** Valuation appointment chosen on the form: YYYY-MM-DD (Lusaka) and HH:MM. */
  meetingDate: string;
  meetingTime: string;
  consent: boolean;
}

export interface NextOfKin {
  name: string;
  relationship: string;
  mobile: string;
}

/** A document uploaded with an online application (data/uploads/<request id>/, or requests/<request id>/ on Vercel). */
export interface StoredFile {
  id: string;
  kind: DocumentKind;
  /** Original file name, cleaned, for display only. */
  name: string;
  /** Type detected from the file's contents. */
  type: string;
  size: number;
}

export type LoanRequestStatus = 'New' | 'Contacted' | 'Approved' | 'Rejected' | 'Registered in Excel' | 'Not proceeding';

export const LOAN_REQUEST_STATUSES: LoanRequestStatus[] = ['New', 'Contacted', 'Approved', 'Rejected', 'Registered in Excel', 'Not proceeding'];

/** Statuses staff may choose by hand. Approved and Rejected are set only by a decision, which is final. */
export function statusChoices(decision: LoanDecision | null): LoanRequestStatus[] {
  if (!decision) return ['New', 'Contacted', 'Registered in Excel', 'Not proceeding'];
  return decision.outcome === 'Approved' ? ['Approved', 'Registered in Excel'] : ['Rejected'];
}

/** Website: the public Apply form. Office: entered by staff for a client at the office or on the phone. */
export type RequestSource = 'Website' | 'Office';

export interface LoanRequest extends LoanRequestInput {
  id: string;
  submittedAt: string;
  status: LoanRequestStatus;
  staffNote: string;
  updatedAt: string;
  files: StoredFile[];
  source: RequestSource;
  /** Staff member who entered an Office request. */
  addedBy: string;
  decision: LoanDecision | null;
}

export interface LoanDecision {
  outcome: 'Approved' | 'Rejected';
  /** Staff username and time (ISO) of the decision. */
  by: string;
  at: string;
  /** Rejected: the reason. Approved: an optional note. */
  reason: string;
  /** Approved only: the terms printed on the agreement. */
  agreement: Agreement | null;
}

/** What staff confirm when approving: the loan as it will be given, after valuing the security. */
export interface ApprovalInput {
  amount: number;
  productCode: string;
  frequency: string;
  /** Planned disbursement date (YYYY-MM-DD); due dates count from it. */
  disbursementDate: ISODate;
  collateralType: string;
  collateralDescription: string;
  collateralSerial: string;
  /** Market value found at valuation. */
  collateralValue: number;
  /** Condition found at valuation (workbook list "Cond"), or blank. */
  collateralCondition: string;
  /** Keys, charger, logbook, title deed… handed over with the item. */
  collateralAccessories: string;
  /** Who keeps the item during the loan: vehicles often stay with the borrower. */
  heldBy: AssetHolder;
  /** Where the lender keeps it (shelf, safe, tag no.), when the lender holds it. */
  storageLocation: string;
  /** How the money is paid out (workbook list of payment methods), or blank. */
  payoutMethod: string;
  note: string;
}

export const ASSET_HOLDERS = ['CreditFlow', 'Borrower'] as const;
export type AssetHolder = (typeof ASSET_HOLDERS)[number];

export interface Installment { no: number; dueDate: ISODate; amount: number }

/** Everything on the loan agreement, fixed at approval so the PDF never changes afterwards. */
export interface Agreement {
  number: string;
  date: ISODate;
  lender: { name: string; address: string; phone: string; licenceNumber: string };
  productCode: string;
  productName: string;
  termDays: number;
  rate: number;
  frequency: string;
  principal: number;
  interest: number;
  feeRate: number;
  fee: number;
  cashReceived: number;
  totalRepayable: number;
  annualisedCost: number;
  instalments: number;
  instalmentAmount: number;
  disbursementDate: ISODate;
  maturityDate: ISODate;
  schedule: Installment[];
  /** Blank on agreements made before these were asked. */
  payoutMethod?: string;
  collateral: {
    type: string;
    description: string;
    serial: string;
    marketValue: number;
    forcedSaleValue: number;
    maxLoan: number;
    condition?: string;
    accessories?: string;
    heldBy?: AssetHolder;
    storageLocation?: string;
  };
}
