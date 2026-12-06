import { ClipboardCheck, FileCheck, HandCoins, KeyRound } from 'lucide-react';
import PageHero from '../PageHero.tsx';
import { useInfo } from '../PublicLayout.tsx';
import { orList } from '../selection.ts';
import WhatToBring from '../WhatToBring.tsx';

export default function HowItWorksPage() {
  const info = useInfo();
  const methods = info?.paymentMethods.length ? orList(info.paymentMethods) : 'mobile money, bank transfer or cash';
  const steps = [
    { icon: ClipboardCheck, title: 'Apply', text: 'Fill in our short online form or visit our office. Tell us how much you need and what you will pledge.' },
    { icon: FileCheck, title: 'Bring your item for valuation', text: 'Bring your ID, the item and proof that it is yours. We value it and run a short affordability check.' },
    { icon: HandCoins, title: 'Sign and get paid', text: `We explain the Key Facts sheet, we both sign, and you receive your cash by ${methods}.` },
    { icon: KeyRound, title: 'Repay and collect', text: 'Pay on your schedule. Once the balance is fully paid, your item is released back to you.' },
  ];
  return (
    <>
      <PageHero
        name="How it works"
        title="From application to cash in four steps"
        lead="Apply online or at our office. A loan officer guides you through each step, and you see every figure before you sign."
      />
      <section className="section section-dark">
        <div className="container">
          <ol className="steps">
            {steps.map((s, i) => (
              <li key={s.title} className="step">
                <span className="step-no">{i + 1}</span>
                <s.icon size={26} aria-hidden className="step-icon" />
                <h2>{s.title}</h2>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      {info && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <p className="kicker">Step 2</p>
              <h2>What to bring to your valuation</h2>
            </div>
            <WhatToBring info={info} />
          </div>
        </section>
      )}
    </>
  );
}
