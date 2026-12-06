import { ArrowRight, Beef, Boxes, Car, Cog, Gem, House, Laptop, Refrigerator, Shapes, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { pct } from '../../lib/format.ts';
import PageHero from '../PageHero.tsx';
import { usePublicInfo } from '../PublicLayout.tsx';
import WhatToBring from '../WhatToBring.tsx';

const ICONS: Record<string, LucideIcon> = {
  'Motor Vehicle': Car,
  'Land / Property Title': House,
  Electronics: Laptop,
  'Household Appliances': Refrigerator,
  'Jewellery / Gold': Gem,
  'Machinery / Equipment': Cog,
  Livestock: Beef,
  'Business Stock': Boxes,
};

const EXAMPLES: Record<string, string> = {
  'Motor Vehicle': 'Cars, minibuses, trucks',
  'Land / Property Title': 'Title deeds, offer letters',
  Electronics: 'Laptops, phones, TVs',
  'Household Appliances': 'Fridges, freezers, stoves',
  'Jewellery / Gold': 'Gold chains, rings',
  'Machinery / Equipment': 'Generators, tools, machines',
  Livestock: 'Cattle, goats',
  'Business Stock': 'Saleable shop stock',
};

export default function WhatWeAcceptPage() {
  const state = usePublicInfo();
  const info = state.status === 'ready' ? state.info : null;
  const rules = info?.collateralRules ?? [];
  return (
    <>
      <PageHero
        name="What we accept"
        title="Your item is your security"
        lead="We hold your item safely while the loan is open, and release it to you once it is fully repaid."
      />
      <section className="section">
        <div className="container">
          {state.status === 'loading' ? (
            <div className="calc-loading"><div className="spinner" aria-label="Loading" /></div>
          ) : rules.length === 0 ? (
            <p className="notice info">Call us to ask whether we can accept your item.</p>
          ) : (
            <>
              <ul className="accept-grid">
                {rules.map((r) => {
                  const Icon = ICONS[r.type] ?? Shapes;
                  return (
                    <li key={r.type} className="accept-card">
                      <span className="accept-icon"><Icon size={24} aria-hidden /></span>
                      <div>
                        <h2>{r.type}</h2>
                        <p>{EXAMPLES[r.type] ?? 'Ask us about other valuables'}</p>
                      </div>
                      <p className="accept-share">up to <strong>{pct((1 - r.haircut) * r.maxLtv, 0)}</strong> of value</p>
                    </li>
                  );
                })}
              </ul>
              <div className="value-explain">
                <div>
                  <h2>How much can my item get me?</h2>
                  <p>
                    We work out a quick-sale value for your item, then lend up to a set share of it. The percentages above
                    show the most you can borrow against each kind of item, as a share of its market value.
                  </p>
                </div>
                <Link to="/calculator?tab=item" className="btn btn-primary">Work it out <ArrowRight size={18} aria-hidden /></Link>
              </div>
            </>
          )}
        </div>
      </section>
      {info && (
        <section className="section section-tint">
          <div className="container">
            <div className="section-head">
              <p className="kicker">When you come in</p>
              <h2>What to bring</h2>
            </div>
            <WhatToBring info={info} />
          </div>
        </section>
      )}
    </>
  );
}
