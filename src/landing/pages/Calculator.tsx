import { ArrowRight, Info, Phone } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { PublicInfo } from '../../../shared/types.ts';
import { collateralEstimate, quote } from '../../../shared/pricing.ts';
import { money, pct } from '../../lib/format.ts';
import PageHero from '../PageHero.tsx';
import { usePublicInfo } from '../PublicLayout.tsx';
import { applyUrl, defaultSelection, type Selection } from '../selection.ts';

const FREQ_HINT: Record<string, string> = { 'At Maturity': 'One payment', Weekly: 'Every week', Daily: 'Every day' };

function repaymentText(n: number, amount: number, last: number, frequency: string, termDays: number): string {
  if (n === 1) return `One payment of ${money(amount)} on day ${termDays}`;
  const unit = frequency === 'Daily' ? 'daily' : 'weekly';
  return last !== amount
    ? `${n} ${unit} payments of ${money(amount)} (last one ${money(last)})`
    : `${n} ${unit} payments of ${money(amount)}`;
}

export default function CalculatorPage() {
  const state = usePublicInfo();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'item' ? 'capacity' : 'repay';
  const setTab = (t: 'repay' | 'capacity') => setParams(t === 'capacity' ? { tab: 'item' } : {}, { replace: true });
  const [picked, setPicked] = useState<Selection | null>(null);
  const [collateralType, setCollateralType] = useState('Motor Vehicle');
  const [itemValue, setItemValue] = useState(20000);
  const ids = { amount: useId(), value: useId(), type: useId() };

  const info = state.status === 'ready' ? state.info : null;
  const selection = picked ?? defaultSelection(info);
  const apply = (s: Partial<Selection>) => navigate(applyUrl(s));

  return (
    <>
      <PageHero
        name="Calculator"
        title="Know your repayment before you apply"
        lead="The same pricing our loan officers use, so there are no surprises at the counter."
      />
      <section className="section">
        <div className="container">
          {!info ? (
            state.status === 'loading'
              ? <div className="calc-loading"><div className="spinner" aria-label="Loading rates" /></div>
              : <p className="notice info"><Phone size={16} aria-hidden /> Our rates are being updated. Please call us for a quote.</p>
          ) : (
            <>
              <div className="calc-tabs" role="tablist" aria-label="Calculator">
                <button role="tab" aria-selected={tab === 'repay'} onClick={() => setTab('repay')}>What will I repay?</button>
                <button role="tab" aria-selected={tab === 'capacity'} onClick={() => setTab('capacity')}>How much can my item get me?</button>
              </div>
              {tab === 'repay'
                ? <RepayCalculator info={info} selection={selection} onChange={setPicked} onApply={apply} amountId={ids.amount} />
                : (
                  <CapacityCalculator
                    info={info}
                    type={collateralType}
                    value={itemValue}
                    onType={setCollateralType}
                    onValue={setItemValue}
                    ids={ids}
                    onApply={(amount) => apply({ ...selection, amount, collateralType, collateralValue: itemValue })}
                  />
                )}
            </>
          )}
        </div>
      </section>
    </>
  );
}

function RepayCalculator({ info, selection, onChange, onApply, amountId }: {
  info: PublicInfo;
  selection: Selection;
  onChange: (s: Selection) => void;
  onApply: (s: Selection) => void;
  amountId: string;
}) {
  const product = info.products.find((p) => p.code === selection.productCode) ?? info.products[0];
  const q = useMemo(
    () => (product ? quote(Math.max(0, selection.amount || 0), product, selection.frequency, info.processingFeeRate) : null),
    [product, selection.amount, selection.frequency, info.processingFeeRate],
  );
  if (!product || !q) return null;

  return (
    <div className="calc-grid">
      <div className="calc-controls card">
        <label className="field" htmlFor={amountId}>
          <span>How much do you need?</span>
          <div className="input-prefix">
            <b>K</b>
            <input
              id={amountId}
              className="input amount-input"
              type="number"
              inputMode="decimal"
              min={100}
              step={100}
              value={selection.amount || ''}
              onChange={(e) => onChange({ ...selection, amount: Number(e.target.value) })}
            />
          </div>
          <input
            className="range"
            type="range"
            min={100}
            max={50000}
            step={100}
            value={Math.min(50000, Math.max(100, selection.amount || 100))}
            onChange={(e) => onChange({ ...selection, amount: Number(e.target.value) })}
            aria-label="Loan amount slider"
          />
          <span className="range-scale"><span>K100</span><span>K50,000+</span></span>
        </label>

        <div className="field">
          <span>For how long?</span>
          <div className="segmented">
            {info.products.map((p) => (
              <button key={p.code} type="button" aria-pressed={p.code === product.code} onClick={() => onChange({ ...selection, productCode: p.code })}>
                {p.name}
                <small>{pct(p.rate, 0)} flat</small>
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span>How would you like to repay?</span>
          <div className="segmented">
            {info.frequencies.map((f) => (
              <button key={f} type="button" aria-pressed={f === selection.frequency} onClick={() => onChange({ ...selection, frequency: f })}>
                {f}
                <small>{FREQ_HINT[f] ?? ''}</small>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="calc-result" aria-live="polite">
        <p className="result-label">Total you repay</p>
        <p className="result-big">{money(q.totalRepayable)}</p>
        <p className="result-sub">{repaymentText(q.instalments, q.instalmentAmount, q.lastInstalment, selection.frequency, q.termDays)}</p>
        <dl className="result-rows">
          <div><dt>Cash you receive</dt><dd>{money(q.cashReceived)}</dd></div>
          <div><dt>Interest ({pct(q.rate, 0)} flat for {q.termDays} days)</dt><dd>{money(q.interest)}</dd></div>
          <div><dt>Processing fee</dt><dd>{q.fee > 0 ? money(q.fee) : 'None'}</dd></div>
          <div className="muted-row">
            <dt>
              Annualised cost (simple)
              <span className="tip" tabIndex={0} aria-label="The term charge scaled to a full year, as shown on your Key Facts sheet.">
                <Info size={14} aria-hidden />
              </span>
            </dt>
            <dd>{pct(q.annualisedCost)}</dd>
          </div>
        </dl>
        <button type="button" className="btn btn-accent result-cta" onClick={() => onApply(selection)} disabled={q.principal < 100}>
          Apply with these figures <ArrowRight size={18} aria-hidden />
        </button>
        <p className="result-note">A quote, not an offer. Your loan depends on our valuation of your item and a short assessment.</p>
      </div>
    </div>
  );
}

function CapacityCalculator({ info, type, value, onType, onValue, onApply, ids }: {
  info: PublicInfo;
  type: string;
  value: number;
  onType: (t: string) => void;
  onValue: (v: number) => void;
  onApply: (amount: number) => void;
  ids: { value: string; type: string };
}) {
  const rule = info.collateralRules.find((r) => r.type === type) ?? info.collateralRules[0];
  if (!rule) return null;
  const est = collateralEstimate(Math.max(0, value || 0), rule);
  const share = (1 - rule.haircut) * rule.maxLtv;
  const offer = Math.floor(est.maxLoan / 50) * 50;

  return (
    <div className="calc-grid">
      <div className="calc-controls card">
        <label className="field" htmlFor={ids.type}>
          <span>What will you pledge?</span>
          <select id={ids.type} className="select" value={rule.type} onChange={(e) => onType(e.target.value)}>
            {info.collateralRules.map((r) => <option key={r.type}>{r.type}</option>)}
          </select>
        </label>
        <label className="field" htmlFor={ids.value}>
          <span>What is it worth today?</span>
          <div className="input-prefix">
            <b>K</b>
            <input
              id={ids.value}
              className="input amount-input"
              type="number"
              inputMode="decimal"
              min={0}
              step={500}
              value={value || ''}
              onChange={(e) => onValue(Number(e.target.value))}
            />
          </div>
          <span className="hint">Its realistic resale price in Lusaka, not what you paid for it.</span>
        </label>
        <p className="capacity-explain">
          For {rule.type.toLowerCase()} we lend up to <strong>{pct(share)}</strong> of the market value:
          we take a quick-sale value ({pct(1 - rule.haircut, 0)} of market value) and lend up to {pct(rule.maxLtv, 0)} of that.
        </p>
      </div>

      <div className="calc-result" aria-live="polite">
        <p className="result-label">You could borrow up to</p>
        <p className="result-big">{money(offer, { whole: true })}</p>
        <p className="result-sub">against {rule.type.toLowerCase()} worth {money(est.marketValue, { whole: true })}</p>
        <dl className="result-rows">
          <div><dt>Market value</dt><dd>{money(est.marketValue)}</dd></div>
          <div><dt>Quick-sale value</dt><dd>{money(est.forcedSaleValue)}</dd></div>
          <div><dt>Lending limit on quick-sale value</dt><dd>{pct(est.maxLtv, 0)}</dd></div>
        </dl>
        <button type="button" className="btn btn-accent result-cta" onClick={() => onApply(offer)} disabled={offer < 100}>
          Apply for {money(offer, { whole: true })} <ArrowRight size={18} aria-hidden />
        </button>
        <p className="result-note">An estimate. The final amount follows our in-person valuation of your item.</p>
      </div>
    </div>
  );
}
