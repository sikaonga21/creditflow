import { ArrowRight, Calculator, CircleHelp, HandCoins, ListChecks, MapPin, ShieldCheck, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { quote } from '../../../shared/pricing.ts';
import { money, pct } from '../../lib/format.ts';
import { OFFICES_TEXT, PHONES } from '../contact.ts';
import Hero from '../Hero.tsx';
import { useInfo, usePageTitle } from '../PublicLayout.tsx';

interface Card { to: string; icon: LucideIcon; title: string; figure: string; text: string }

export default function HomePage() {
  usePageTitle('');
  const info = useInfo();
  const products = info ? [...info.products].sort((a, b) => a.termDays - b.termDays) : [];
  const shortest = products[0];
  const longest = products.at(-1);
  const minRate = products.length ? Math.min(...products.map((p) => p.rate)) : null;
  const example = longest && info ? quote(1000, longest, 'At Maturity', info.processingFeeRate) : null;
  const kinds = info?.collateralRules.length ?? 0;

  const cards: Card[] = [
    {
      to: '/loans', icon: HandCoins, title: 'Loans',
      figure: minRate !== null ? `From ${pct(minRate, 0)} flat` : 'Short-term loans',
      text: shortest && longest ? `Terms from ${shortest.name.toLowerCase()} to ${longest.name.toLowerCase()}, with one flat charge.` : 'One flat charge for the whole term.',
    },
    {
      to: '/calculator', icon: Calculator, title: 'Calculator',
      figure: example ? `${money(1000, { whole: true })} → ${money(example.totalRepayable, { whole: true })}` : 'Know your repayment',
      text: example && longest ? `Borrow ${money(1000, { whole: true })} for ${longest.termDays} days and repay ${money(example.totalRepayable, { whole: true })}. Try your own amount.` : 'See exactly what you will repay before you apply.',
    },
    {
      to: '/how-it-works', icon: ListChecks, title: 'How it works',
      figure: 'Four steps',
      text: 'Apply, bring your item for valuation, sign and get paid, then repay and collect.',
    },
    {
      to: '/what-we-accept', icon: ShieldCheck, title: 'What we accept',
      figure: kinds ? `${kinds} kinds of security` : 'Your item is your security',
      text: 'Cars, title deeds, electronics, gold, equipment and more.',
    },
    {
      to: '/faq', icon: CircleHelp, title: 'FAQ',
      figure: 'Good to know',
      text: 'Interest, late payment, repaying early and getting your item back.',
    },
    {
      to: '/contact', icon: MapPin, title: 'Contact',
      figure: PHONES[0].label,
      text: `Offices in ${OFFICES_TEXT}. Call, WhatsApp, visit us or apply online.`,
    },
  ];

  return (
    <>
      <Hero info={info} />
      <section className="section section-tint">
        <div className="container">
          <div className="section-head">
            <p className="kicker">Explore</p>
            <h2>Everything you need to borrow with confidence</h2>
          </div>
          <ul className="explore-grid">
            {cards.map((c) => (
              <li key={c.to}>
                <Link to={c.to} className="explore-card">
                  <span className="explore-icon"><c.icon size={22} aria-hidden /></span>
                  <span className="explore-title">{c.title}</span>
                  <span className="explore-figure">{c.figure}</span>
                  <span className="explore-text">{c.text}</span>
                  <span className="explore-go">Open {c.title.toLowerCase() === 'faq' ? 'FAQ' : c.title.toLowerCase()} <ArrowRight size={16} aria-hidden /></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
