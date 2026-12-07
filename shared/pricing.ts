// Loan pricing, mirroring the workbook formulas (Applications J:Q and Collateral M:O)
// so the public calculator quotes exactly what the Excel system will charge.
import type { CollateralRule, Product } from './types.ts';

/** Excel ROUND(x, 2) for the positive amounts used here. */
export const round2 = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;

export interface Quote {
  principal: number;
  interest: number;
  fee: number;
  cashReceived: number;
  totalRepayable: number;
  instalments: number;
  instalmentAmount: number;
  lastInstalment: number;
  annualisedCost: number;
  termDays: number;
  rate: number;
}

/**
 * The loans on offer: for each term, the last code in the workbook's product table. A new rate
 * gets a new code below the old one (Settings: "NEVER edit a code already used on a loan"), so
 * older codes stay in the workbook for the loans that use them but are no longer offered.
 */
export function currentProducts(products: Product[]): Product[] {
  const latest = new Map<number, Product>();
  for (const p of products) latest.set(p.termDays, p);
  return products.filter((p) => latest.get(p.termDays) === p);
}

/** Ap_N: Daily = one per day, Weekly = whole weeks in the term (min 1), At Maturity = 1. */
export function instalmentCount(termDays: number, frequency: string): number {
  if (frequency === 'Daily') return termDays;
  if (frequency === 'Weekly') return Math.max(1, Math.floor(termDays / 7));
  return 1;
}

export function quote(principal: number, product: Product, frequency: string, feeRate: number): Quote {
  const interest = round2(principal * product.rate);
  const fee = round2(principal * feeRate);
  const totalRepayable = round2(principal + interest);
  const instalments = instalmentCount(product.termDays, frequency);
  const instalmentAmount = round2(totalRepayable / instalments);
  // The workbook's last instalment absorbs the rounding difference.
  const lastInstalment = round2(totalRepayable - instalmentAmount * (instalments - 1));
  return {
    principal,
    interest,
    fee,
    cashReceived: round2(principal - fee),
    totalRepayable,
    instalments,
    instalmentAmount,
    lastInstalment,
    annualisedCost: principal > 0 ? ((interest + fee) / principal) * (365 / product.termDays) : 0,
    termDays: product.termDays,
    rate: product.rate,
  };
}

export interface CollateralEstimate {
  marketValue: number;
  forcedSaleValue: number;
  maxLtv: number;
  maxLoan: number;
}

/** Co_FSV = market value × (1 − haircut); Co_MaxLoan = FSV × max LTV for the collateral type. */
export function collateralEstimate(marketValue: number, rule: CollateralRule): CollateralEstimate {
  const forcedSaleValue = round2(marketValue * (1 - rule.haircut));
  return {
    marketValue,
    forcedSaleValue,
    maxLtv: rule.maxLtv,
    maxLoan: round2(forcedSaleValue * rule.maxLtv),
  };
}
