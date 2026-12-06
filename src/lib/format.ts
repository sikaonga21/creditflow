const moneyFmt = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const wholeFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Zambian Kwacha: K1,220.00 (negative: -K1,220.00). */
export function money(n: number | null | undefined, opts: { whole?: boolean } = {}): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  const s = (opts.whole ? wholeFmt : moneyFmt).format(Math.abs(n));
  return `${n < 0 ? '-' : ''}K${s}`;
}

/** Compact axis label: K1.2k, K35k, K1.4m. */
export function moneyShort(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1_000_000) return `${sign}K${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}m`;
  if (a >= 1_000) return `${sign}K${(a / 1_000).toFixed(a >= 10_000 ? 0 : 1)}k`;
  return `${sign}K${wholeFmt.format(a)}`;
}

export function pct(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  const v = n * 100;
  return `${v.toFixed(Number.isInteger(Math.round(v * 10 ** digits) / 10 ** digits) ? 0 : digits)}%`;
}

export function count(n: number | null | undefined): string {
  return n === null || n === undefined || !Number.isFinite(n) ? '–' : wholeFmt.format(n);
}

/** ISO date (YYYY-MM-DD) to "29 Nov 2026". */
export function date(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '–';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dateTimeFmt.format(d);
}

export function monthLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

export const dash = (s: string | null | undefined): string => (s && s.trim() ? s : '–');
