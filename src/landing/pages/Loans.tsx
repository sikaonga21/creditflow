import { ArrowRight, CalendarCheck, CalendarDays, CalendarRange, Calculator, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { instalmentCount, quote } from '../../../shared/pricing.ts';
import { money, pct } from '../../lib/format.ts';
import PageHero from '../PageHero.tsx';
import { usePublicInfo } from '../PublicLayout.tsx';
import { applyUrl, defaultSelection } from '../selection.ts';
import { LOAN_POLICY } from '../terms.ts';

const FREQ: Record<string, { icon: LucideIcon; text: string }> = {
  'At Maturity': { icon: CalendarCheck, text: 'Repay the full amount in one payment at the end of the term.' },
  Weekly: { icon: CalendarRange, text: 'Spread it into equal weekly payments.' },
  Daily: { icon: CalendarDays, text: 'Small daily payments, suited to traders with daily takings.' },
};

export default function LoansPage() {
  const state = usePublicInfo();
  const info = state.status === 'ready' ? state.info : null;
  const products = info ? [...info.products].sort((a, b) => a.termDays - b.termDays) : [];

  return (
    <>
      <PageHero
        name="Loans"
        title="Short-term loans with one flat charge"
        lead="Your interest rate is fixed by the term you choose and charged once for the whole term. It is never compounded, and you can settle early at any time with no extra charge."
      />

      <section className="section">
        <div className="container">
          {state.status === 'loading' ? (
            <div className="calc-loading"><div className="spinner" aria-label="Loading loans" /></div>
          ) : products.length === 0 ? (
            <p className="notice info">Call us for our current loan terms.</p>
          ) : (
            <>
              <div className="product-grid">
                {products.map((p) => {
                  const q = quote(1000, p, 'At Maturity', info!.processingFeeRate);
                  return (
                    <article key={p.code} className="product-card">
                      <h2>{p.name}</h2>
                      <p className="product-rate"><strong>{pct(p.rate, 0)}</strong> flat for {p.termDays} days</p>
                      <dl>
                        <div><dt>Borrow</dt><dd>{money(1000, { whole: true })}</dd></div>
                        <div><dt>Repay</dt><dd>{money(q.totalRepayable, { whole: true })}</dd></div>
                      </dl>
                      <p className="product-apr">Annualised cost {pct(p.annualised, 0)} (simple)</p>
                      <Link className="btn btn-ghost btn-sm" to={applyUrl({ ...defaultSelection(info), productCode: p.code })}>
                        Apply for {p.name.toLowerCase()} <ArrowRight size={16} aria-hidden />
                      </Link>
                    </article>
                  );
                })}
              </div>
              <p className="products-foot">
                {info!.processingFeeRate > 0 ? `A processing fee of ${pct(info!.processingFeeRate)} is deducted at pay-out. ` : 'No processing fee. '}
                <Link to="/calculator">Work out your own amount <Calculator size={15} aria-hidden /></Link>
              </p>
            </>
          )}
        </div>
      </section>

      {info && info.frequencies.length > 0 && (
        <section className="section section-tint">
          <div className="container">
            <div className="section-head">
              <p className="kicker">Ways to repay</p>
              <h2>Pay in one go, or in smaller parts</h2>
              <p>The total is the same whichever way you choose. Only the timing of your payments changes.</p>
            </div>
            <div className="freq-grid">
              {info.frequencies.map((f) => {
                const meta = FREQ[f];
                const Icon = meta?.icon ?? CalendarCheck;
                return (
                  <article key={f} className="freq-card">
                    <Icon size={24} aria-hidden />
                    <h3>{f}</h3>
                    <p>{meta?.text ?? 'Ask us about this repayment option.'}</p>
                    <ul>
                      {products.map((p) => {
                        const n = instalmentCount(p.termDays, f);
                        return <li key={p.code}><span>{p.name}</span><b>{n === 1 ? '1 payment' : `${n} payments`}</b></li>;
                      })}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <div className="section-head">
            <p className="kicker">Late payments &amp; collateral policy</p>
            <h2>No surprises if things change</h2>
            <p>What happens if you settle early, pay late or cannot repay. The same terms are in the agreement you sign.</p>
          </div>
          <ol className="policy-list">
            {LOAN_POLICY.map((p, i) => (
              <li key={p.title} className="policy-item">
                <span className="policy-no" aria-hidden>{i + 1}</span>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
}
