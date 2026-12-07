import { ArrowRight, MessageCircle, Phone } from 'lucide-react';
import { Link } from 'react-router';
import { PHONES } from './contact.ts';

export default function CtaBand() {
  const [main, other] = PHONES;
  return (
    <section className="cta-band">
      <div className="container cta-inner">
        <div>
          <h2>Life happens. Credit still flows.</h2>
          <p>Apply online in about five minutes, or call or WhatsApp a loan officer on {main.label}{other ? ` or ${other.label}` : ''}.</p>
        </div>
        <div className="cta-actions">
          <Link to="/apply" className="btn btn-accent">Apply now <ArrowRight size={18} aria-hidden /></Link>
          <a href={`tel:${main.tel}`} className="btn btn-outline-light"><Phone size={16} aria-hidden /> {main.label}</a>
          <a href={main.whatsapp} className="btn btn-outline-light" target="_blank" rel="noopener"><MessageCircle size={16} aria-hidden /> WhatsApp</a>
        </div>
      </div>
    </section>
  );
}
