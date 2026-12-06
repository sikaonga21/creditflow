import { ArrowRight, Phone } from 'lucide-react';
import { Link } from 'react-router';

export default function CtaBand({ phone }: { phone: string }) {
  return (
    <section className="cta-band">
      <div className="container cta-inner">
        <div>
          <h2>Life happens. Credit still flows.</h2>
          <p>Apply online in about five minutes, or call us and a loan officer will help.</p>
        </div>
        <div className="cta-actions">
          <Link to="/apply" className="btn btn-accent">Apply now <ArrowRight size={18} aria-hidden /></Link>
          {phone && <a href={`tel:${phone}`} className="btn btn-outline-light"><Phone size={16} aria-hidden /> {phone}</a>}
        </div>
      </div>
    </section>
  );
}
