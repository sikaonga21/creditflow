// The loan agreement a borrower receives once staff approve an application. The terms are
// worked out here with the workbook's own formulas (the server saves them at approval; the
// admin panel previews them), and the PDF follows the workbook's Key_Facts sheet.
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
    collateral: {
      type: input.collateralType,
      description: input.collateralDescription,
      serial: input.collateralSerial,
      marketValue: input.collateralValue,
      forcedSaleValue: security?.forcedSaleValue ?? input.collateralValue,
      maxLoan: security?.maxLoan ?? 0,
    },
  };
}

/**
 * The terms printed on every agreement. Items 1–4 are the Key_Facts sheet's key terms and 5 is
 * the workbook Guide's early-settlement rule. The workbook asks that a lawyer confirm this
 * wording before use: change it here and every agreement made afterwards uses the new text.
 */
export const AGREEMENT_TERMS: string[] = [
  'Interest is a single flat charge for the whole term. It is not compounded, and no penalty interest is added after the due date.',
  'Payments are applied to interest first, then to the amount borrowed.',
  'The security is returned to the borrower once the total amount owed is paid in full.',
  'If the loan is not repaid, the lender may lawfully sell the security after giving due notice. Any money from the sale above the amount owed and lawful costs is paid back to the borrower.',
  'The borrower may repay early at any time. The full interest for the term still applies unless the lender agrees in writing to reduce it.',
];

export const BORROWER_DECLARATION =
  'I confirm that the details I have given are true, that the security belongs to me, and that this agreement has been explained to me. '
  + 'I have received a copy of it.';
