import type { PublicInfo } from '../../shared/types.ts';

/** What the visitor picked in the calculator; carried to the Apply page in the URL. */
export interface Selection {
  productCode: string;
  amount: number;
  frequency: string;
  collateralType?: string;
  collateralValue?: number;
}

/** Default: the longest term the workbook offers (lowest annualised cost), paid at maturity. */
export function defaultSelection(info: PublicInfo | null): Selection {
  const longest = info ? [...info.products].sort((a, b) => b.termDays - a.termDays)[0] : undefined;
  return { productCode: longest?.code ?? 'P30', amount: 2000, frequency: info?.frequencies[0] ?? 'At Maturity' };
}

export function applyUrl(s: Partial<Selection>): string {
  const p = new URLSearchParams();
  if (s.productCode) p.set('product', s.productCode);
  if (s.amount) p.set('amount', String(s.amount));
  if (s.frequency) p.set('frequency', s.frequency);
  if (s.collateralType) p.set('collateral', s.collateralType);
  if (s.collateralValue) p.set('value', String(s.collateralValue));
  const q = p.toString();
  return q ? `/apply?${q}` : '/apply';
}

export function readSelection(params: URLSearchParams): Partial<Selection> {
  const num = (k: string) => { const n = Number(params.get(k)); return Number.isFinite(n) && n > 0 ? n : undefined; };
  return {
    productCode: params.get('product') ?? undefined,
    amount: num('amount'),
    frequency: params.get('frequency') ?? undefined,
    collateralType: params.get('collateral') ?? undefined,
    collateralValue: num('value'),
  };
}

/** Fill gaps in a (possibly hand-edited) URL selection, keeping only values the workbook offers. */
export function withDefaults(s: Partial<Selection>, info: PublicInfo | null): Selection {
  const d = defaultSelection(info);
  const ok = <T,>(v: T | undefined, allowed: T[] | undefined): v is T => v !== undefined && (!allowed || allowed.includes(v));
  return {
    productCode: ok(s.productCode, info?.products.map((p) => p.code)) ? s.productCode : d.productCode,
    amount: s.amount ?? d.amount,
    frequency: ok(s.frequency, info?.frequencies) ? s.frequency : d.frequency,
    collateralType: ok(s.collateralType, info?.collateralRules.map((r) => r.type)) ? s.collateralType : undefined,
    collateralValue: s.collateralValue,
  };
}

/** "a, b, c" → "a, b or c" */
export const orList = (items: string[]): string => items.join(', ').replace(/, ([^,]*)$/, ' or $1');
