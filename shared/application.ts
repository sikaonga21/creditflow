// Rules for the online loan application that the website and the server both apply,
// so the form can warn early and the server enforces the same limits.

// ---------- documents ----------

export type DocumentKind = 'id' | 'statement' | 'collateral' | 'residence';

export interface DocumentRule {
  kind: DocumentKind;
  /** Name used in the admin panel. The form personalises the ID label (e.g. "Copy of your NRC"). */
  label: string;
  hint: string;
  missing: string;
  maxFiles: number;
}

export const DOCUMENTS: DocumentRule[] = [
  {
    kind: 'id', label: 'ID document', maxFiles: 2,
    hint: 'Front and back of your NRC, or the photo page of your passport.',
    missing: 'Please add a photo or scan of your ID.',
  },
  {
    kind: 'statement', label: 'Bank slip or mobile money statement', maxFiles: 3,
    hint: 'A recent bank slip or statement, or your mobile money statement.',
    missing: 'Please add a bank slip or mobile money statement.',
  },
  {
    kind: 'collateral', label: 'Photos of the item (collateral)', maxFiles: 6,
    hint: 'Clear photos of the item you are pledging, and its papers if you have them.',
    missing: 'Please add at least one photo of your item.',
  },
  {
    kind: 'residence', label: 'Proof of residence', maxFiles: 2,
    hint: 'A recent utility bill, lease agreement or letter from your landlord.',
    missing: 'Please add proof of where you live.',
  },
];

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
export const ACCEPT_ATTR = 'image/jpeg,image/png,image/webp,application/pdf';
export const FILE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/** The real file type from its first bytes, whatever the name or browser claims. */
export function sniffType(b: Uint8Array): string | null {
  const at = (offset: number, ...sig: number[]) => sig.every((x, i) => b[offset + i] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  // PDFs may have a few junk bytes before the header.
  for (let i = 0; i < Math.min(1024, b.length - 5); i++) if (at(i, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  return null;
}

// ---------- next of kin ----------

export const KIN_RELATIONSHIPS = ['Spouse', 'Parent', 'Child', 'Brother or sister', 'Other relative', 'Friend', 'Workmate', 'Other'];

/** Last nine digits, so 0971234567 and +260971234567 compare equal. */
export const phoneKey = (p: string): string => p.replace(/\D/g, '').slice(-9);

// ---------- valuation appointment ----------

/**
 * Office hours offered for valuation appointments, by weekday (0 = Sunday).
 * `first` and `last` are the first and last hourly slots. Leave a day out to close it.
 */
export const OFFICE_HOURS: Partial<Record<number, { first: number; last: number }>> = {
  1: { first: 8, last: 16 },
  2: { first: 8, last: 16 },
  3: { first: 8, last: 16 },
  4: { first: 8, last: 16 },
  5: { first: 8, last: 16 },
  6: { first: 9, last: 12 },
};
/** How far ahead customers can book, in calendar days (from tomorrow). */
export const BOOKING_DAYS_AHEAD = 14;
const TIME_ZONE = 'Africa/Lusaka';

/** Today's date in Lusaka as YYYY-MM-DD. */
export const lusakaToday = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const asDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number): string => {
  const d = asDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Open days customers can choose, starting tomorrow. */
export function meetingDays(today = lusakaToday()): string[] {
  const days: string[] = [];
  for (let i = 1; i <= BOOKING_DAYS_AHEAD; i++) {
    const d = addDays(today, i);
    if (OFFICE_HOURS[asDate(d).getUTCDay()]) days.push(d);
  }
  return days;
}

/** Hourly slots ("08:00", "09:00", …) on a given day. */
export function meetingSlots(iso: string): string[] {
  const h = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? OFFICE_HOURS[asDate(iso).getUTCDay()] : undefined;
  if (!h) return [];
  return Array.from({ length: h.last - h.first + 1 }, (_, i) => `${String(h.first + i).padStart(2, '0')}:00`);
}

export function dayParts(iso: string): { weekday: string; day: string; month: string } {
  const d = asDate(iso);
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
  return { weekday: f({ weekday: 'short' }), day: f({ day: 'numeric' }), month: f({ month: 'short' }) };
}

/** "Tuesday 8 December, 10:00" */
export function meetingLabel(date: string, time: string): string {
  if (!date) return '';
  const d = asDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  return time ? `${d}, ${time}` : d;
}
