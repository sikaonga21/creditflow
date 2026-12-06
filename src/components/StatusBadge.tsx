import { CircleAlert, CircleCheck, CircleDot, Clock, Info } from 'lucide-react';

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral';

const GOOD = /^(ok|active|current|approved|approve|settled|released|disbursed|yes|registered in excel|a - low)$/i;
const BAD = /(error|overdue|declined|decline|rejected|default|written off|blacklisted|duplicate|missing|before settlement|unknown|not proceeding|d - high|^no$|sold|fix |problem|required|own application|negative)/i;
const WARN = /(review|due today|pending|awaiting|refer|maturing|ready for release|held|upcoming|c - elevated|b - moderate|incomplete|contacted|partly)/i;
const INFO = /^(new|registered|inactive)$/i;

/** Picks a tone from the workbook's own status words. */
export function toneOf(status: string): Tone {
  const s = status.trim();
  if (!s) return 'neutral';
  if (GOOD.test(s)) return 'good';
  if (BAD.test(s)) return 'bad';
  if (WARN.test(s)) return 'warn';
  if (INFO.test(s)) return 'info';
  return 'neutral';
}

const ICONS = { good: CircleCheck, bad: CircleAlert, warn: Clock, info: Info, neutral: CircleDot };

export default function StatusBadge({ status, tone }: { status: string; tone?: Tone }) {
  if (!status.trim()) return <span style={{ color: 'var(--ink-3)' }}>–</span>;
  const t = tone ?? toneOf(status);
  const Icon = ICONS[t];
  return (
    <span className={`badge ${t}`}>
      <Icon size={13} strokeWidth={2.4} aria-hidden />
      {status}
    </span>
  );
}
