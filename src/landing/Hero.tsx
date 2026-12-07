import { ArrowRight, BadgeCheck, Calculator, ShieldCheck, Smartphone } from 'lucide-react';
import { Link } from 'react-router';
import type { PublicInfo } from '../../shared/types.ts';
import { quote } from '../../shared/pricing.ts';
import { money, pct } from '../lib/format.ts';

export default function Hero({ info }: { info: PublicInfo | null }) {
  const products = info?.products ?? [];
  const sorted = [...products].sort((a, b) => a.termDays - b.termDays);
  const shortest = sorted[0];
  const longest = sorted.at(-1);
  const minRate = products.length ? Math.min(...products.map((p) => p.rate)) : null;
  const example = longest && info ? quote(1000, longest, 'At Maturity', info.processingFeeRate) : null;
  const methods = info?.paymentMethods ?? [];

  return (
    <section className="hero" id="top">
      <svg className="hero-flow" viewBox="0 0 1440 640" preserveAspectRatio="none" aria-hidden>
        <path d="M-40 520 C 300 420, 520 600, 860 430 S 1300 260, 1500 300" />
        <path d="M-40 580 C 320 480, 560 640, 900 480 S 1320 330, 1500 360" />
        <path d="M-40 460 C 280 370, 520 540, 820 380 S 1280 200, 1500 240" />
      </svg>
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow"><ShieldCheck size={16} aria-hidden /> Collateral-based loans in Lusaka &amp; Kitwe</p>
          <h1>
            Borrow against <span className="grad-text">what you own.</span>
          </h1>
          <p className="lead">
            Pledge your car, laptop, gold or title deed and get cash for life's moments.
            One flat charge for the term, shown in full before you sign. Your item comes back the day you settle.
          </p>
          <div className="hero-ctas">
            <Link to="/apply" className="btn btn-accent">Apply for a loan <ArrowRight size={18} aria-hidden /></Link>
            <Link to="/calculator" className="btn btn-ghost"><Calculator size={18} aria-hidden /> Work out my repayment</Link>
          </div>
          <dl className="hero-facts">
            <div>
              <dt>Flat charge from</dt>
              <dd>{minRate !== null ? pct(minRate, 0) : '–'}</dd>
            </div>
            <div>
              <dt>Loan terms</dt>
              <dd>{shortest && longest ? `${shortest.name} to ${longest.name.toLowerCase()}` : '–'}</dd>
            </div>
            <div>
              <dt>Ways to repay</dt>
              <dd>{info ? info.frequencies.join(', ').replace(/, ([^,]*)$/, ' or $1').toLowerCase().replace(/^./, (c) => c.toUpperCase()) : '–'}</dd>
            </div>
          </dl>
        </div>

        <div className="hero-visual">
          <div className="poster-card">
            <img
              src="/brand/campaign-poster.png"
              alt="Life happens. Credit still flows. A smiling man relaxes on a stack of kwacha notes while checking his phone."
              width={647}
              height={763}
            />
          </div>
          {example && longest && (
            <div className="float-chip chip-quote">
              <span className="chip-label">{longest.name} example</span>
              <strong>Borrow {money(example.principal, { whole: true })}</strong>
              <span>repay {money(example.totalRepayable, { whole: true })} on day {longest.termDays}</span>
            </div>
          )}
          {methods.length > 0 && (
            <div className="float-chip chip-pay">
              <Smartphone size={18} aria-hidden />
              <span>Paid out by {methods.slice(0, 3).join(', ')} and more</span>
            </div>
          )}
          <div className="float-chip chip-safe">
            <BadgeCheck size={18} aria-hidden />
            <span>No penalty interest after maturity</span>
          </div>
        </div>
      </div>
    </section>
  );
}
