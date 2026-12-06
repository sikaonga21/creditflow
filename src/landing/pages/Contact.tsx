import { ArrowRight, BadgeCheck, MapPin, Phone, Send } from 'lucide-react';
import { Link } from 'react-router';
import PageHero from '../PageHero.tsx';
import { useInfo } from '../PublicLayout.tsx';

export default function ContactPage() {
  const info = useInfo();
  return (
    <>
      <PageHero
        name="Contact"
        title="Talk to a loan officer"
        lead="Call us, visit our office or apply online. We will help you find the loan that fits."
      />
      <section className="section">
        <div className="container">
          <div className="contact-grid">
            <article className="contact-card">
              <span className="contact-icon"><Phone size={24} aria-hidden /></span>
              <h2>Call us</h2>
              {info?.phone
                ? <a className="contact-big" href={`tel:${info.phone}`}>{info.phone}</a>
                : <p className="contact-big muted">–</p>}
              <p>Ask about rates, what we accept, or an application you have already sent.</p>
            </article>
            <article className="contact-card">
              <span className="contact-icon"><MapPin size={24} aria-hidden /></span>
              <h2>Visit us</h2>
              <p className="contact-big">{info?.address || 'Lusaka, Zambia'}</p>
              <p>Bring your ID, the item you want to pledge and proof that it is yours.</p>
            </article>
            <article className="contact-card">
              <span className="contact-icon"><Send size={24} aria-hidden /></span>
              <h2>Apply online</h2>
              <p className="contact-big">About five minutes</p>
              <p>Send your details and documents, choose a time to bring your item in, and we will call to confirm.</p>
              <Link to="/apply" className="btn btn-primary btn-sm">Apply now <ArrowRight size={16} aria-hidden /></Link>
            </article>
          </div>
          {info?.licenceNumber && (
            <p className="contact-licence"><BadgeCheck size={16} aria-hidden /> {info.businessName}, money-lender licence {info.licenceNumber}</p>
          )}
        </div>
      </section>
    </>
  );
}
