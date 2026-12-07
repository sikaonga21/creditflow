// The loan agreement a borrower receives once staff approve an application. The terms are
// worked out here with the workbook's own formulas (the server saves them at approval; the
// admin panel previews them). The PDF is the office's printed agreement form, filled in.
import { addDays } from './application.ts';
import { collateralEstimate, quote, round2 } from './pricing.ts';
import type { Agreement, ApprovalInput, Installment, Settings } from './types.ts';

/** One agreement per application, so its number follows the application's reference. */
export const agreementNumber = (requestId: string): string => `AGR-${requestId}`;

/**
 * Schedule sheet (Sc_Due, Sc_Amount): instalment k is due k days (Daily) or k weeks after
 * disbursement, and the last one on the maturity date, absorbing any rounding.
 */
export function paymentPlan(
  disbursementDate: string, termDays: number, frequency: string, instalments: number, instalmentAmount: number, totalRepayable: number,
): Installment[] {
  const step = frequency === 'Daily' ? 1 : 7;
  return Array.from({ length: instalments }, (_, i) => {
    const no = i + 1;
    const last = no === instalments;
    return {
      no,
      dueDate: addDays(disbursementDate, last ? termDays : no * step),
      amount: last ? round2(totalRepayable - instalmentAmount * (instalments - 1)) : instalmentAmount,
    };
  });
}

/** What the security supports: forced-sale value × the maximum loan-to-value for its type. */
export function securitySupports(settings: Settings, type: string, marketValue: number) {
  const rule = settings.collateralRules.find((r) => r.type === type);
  return rule ? collateralEstimate(marketValue, rule) : null;
}

/** The agreement for an approved application. `input` must already be checked. */
export function buildAgreement(requestId: string, input: ApprovalInput, settings: Settings, today: string): Agreement {
  const product = settings.products.find((p) => p.code === input.productCode);
  if (!product) throw new Error(`Unknown product ${input.productCode}`);
  const q = quote(input.amount, product, input.frequency, settings.processingFeeRate);
  const security = securitySupports(settings, input.collateralType, input.collateralValue);
  return {
    number: agreementNumber(requestId),
    date: today,
    lender: { name: settings.businessName, address: settings.address, phone: settings.phone, licenceNumber: settings.licenceNumber },
    productCode: product.code,
    productName: product.name,
    termDays: product.termDays,
    rate: product.rate,
    frequency: input.frequency,
    principal: q.principal,
    interest: q.interest,
    feeRate: settings.processingFeeRate,
    fee: q.fee,
    cashReceived: q.cashReceived,
    totalRepayable: q.totalRepayable,
    annualisedCost: q.annualisedCost,
    instalments: q.instalments,
    instalmentAmount: q.instalmentAmount,
    disbursementDate: input.disbursementDate,
    maturityDate: addDays(input.disbursementDate, product.termDays),
    schedule: paymentPlan(input.disbursementDate, product.termDays, input.frequency, q.instalments, q.instalmentAmount, q.totalRepayable),
    payoutMethod: input.payoutMethod,
    collateral: {
      type: input.collateralType,
      description: input.collateralDescription,
      serial: input.collateralSerial,
      marketValue: input.collateralValue,
      forcedSaleValue: security?.forcedSaleValue ?? input.collateralValue,
      maxLoan: security?.maxLoan ?? 0,
      condition: input.collateralCondition,
      accessories: input.collateralAccessories,
      heldBy: input.heldBy,
      storageLocation: input.storageLocation,
    },
  };
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 0–999 in words, British style ("one hundred and five"). */
function hundreds(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const tens = rest < 20 ? ONES[rest] : TENS[Math.floor(rest / 10)] + (rest % 10 ? `-${ONES[rest % 10]}` : '');
  if (!h) return tens;
  return `${ONES[h]} hundred${tens ? ` and ${tens}` : ''}`;
}

function wholeInWords(n: number): string {
  if (n === 0) return 'zero';
  const parts: string[] = [];
  for (const [size, name] of [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']] as const) {
    if (n >= size) { parts.push(`${hundreds(Math.floor(n / size))} ${name}`); n %= size; }
  }
  if (n) parts.push(n < 100 && parts.length ? `and ${hundreds(n)}` : hundreds(n));
  return parts.join(' ');
}

/** The "Amount in words" on the agreement: 1250.5 -> "One thousand two hundred and fifty kwacha and fifty ngwee only". */
export function amountInWords(amount: number): string {
  const cents = Math.round(amount * 100);
  const kwacha = Math.floor(cents / 100);
  const ngwee = cents % 100;
  const words = `${wholeInWords(kwacha)} kwacha${ngwee ? ` and ${wholeInWords(ngwee)} ngwee` : ''} only`;
  return words[0].toUpperCase() + words.slice(1);
}
