import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { pct } from '../../lib/format.ts';
import { PHONES } from '../contact.ts';
import { LATE_CHARGE } from '../terms.ts';
import PageHero from '../PageHero.tsx';
import { useInfo } from '../PublicLayout.tsx';
import { orList } from '../selection.ts';

const PLURAL: Record<string, string> = { Individual: 'individuals', Business: 'businesses', Company: 'companies' };

function whoCanApply(types: string[]): string {
  const names = types.map((t) => PLURAL[t] ?? t.toLowerCase());
  const text = names.length ? names.join(', ').replace(/, ([^,]*)$/, ' and $1') : 'individuals and businesses';
  return text[0].toUpperCase() + text.slice(1);
}

export default function FaqPage() {
  const info = useInfo();
  const methods = info?.paymentMethods.length ? orList(info.paymentMethods) : 'mobile money, bank transfer or cash';
  const maxShare = info?.collateralRules.length ? Math.max(...info.collateralRules.map((r) => (1 - r.haircut) * r.maxLtv)) : null;
  const items: { q: string; a: ReactNode }[] = [
    {
      q: 'Who can apply?',
      a: <>{whoCanApply(info?.customerTypes ?? [])} with a valid ID{info ? ` (${orList(info.idTypes)})` : ''} and an item to pledge as security.</>,
    },
    {
      q: 'How much can I borrow?',
      a: <>It depends on the value of the item you pledge{maxShare !== null ? `: up to ${pct(maxShare, 0)} of its market value, depending on the kind of item` : ''}. <Link to="/calculator?tab=item">Work out what your item can get you</Link>.</>,
    },
    {
      q: 'How is the interest worked out?',
      a: 'Your rate is fixed by the term you choose, and it is one flat charge for the whole term: the amount you borrow times that rate. It is not compounded, and you see the exact total on your loan agreement before you sign.',
    },
    {
      q: 'What happens if I pay late?',
      a: `${LATE_CHARGE} Please talk to us early if you are struggling so we can agree a way forward.`,
    },
    {
      q: 'Can I repay early?',
      a: 'Yes. You may repay or settle your balance before the due date at any time, with no extra charge or penalty. Ask us for your balance first.',
    },
    {
      q: 'Where is my item kept, and when do I get it back?',
      a: 'We keep it in secure storage and record it in our register. It is released to you, after we check your ID, once the full balance is paid.',
    },
    {
      q: 'What if I cannot repay at all?',
      a: 'We first give you a formal written default notice with 7 calendar days to settle the balance. If it is still not settled after those 7 days, we may repossess and sell the item to recover the amount borrowed, the interest and lawful costs. Anything left over after your account is settled is returned to you.',
    },
    {
      q: 'How do I receive the money and make payments?',
      a: `By ${methods}. Always use the reference we give you so your payment is recorded correctly.`,
    },
  ];
  return (
    <>
      <PageHero
        name="FAQ"
        title="Good to know before you borrow"
        lead={<>Still unsure? Call or WhatsApp us on {PHONES.map((p, i) => <span key={p.tel}>{i > 0 && ' or '}<a href={`tel:${p.tel}`}>{p.label}</a></span>)} and a loan officer will talk you through it.</>}
      />
      <section className="section">
        <div className="container">
          <div className="faq-list faq-page">
            {items.map((it) => (
              <details key={it.q} className="faq-item">
                <summary>{it.q}<ChevronDown size={18} aria-hidden /></summary>
                <p>{it.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
