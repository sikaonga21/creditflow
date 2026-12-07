import { ArrowRight, BadgeCheck, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { Link } from 'react-router';
import { OFFICES_TEXT, PHONES } from '../contact.ts';
import PageHero from '../PageHero.tsx';
import { useInfo } from '../PublicLayout.tsx';

export default function ContactPage() {
  const info = useInfo();
  return (
    <>
      <PageHero
        name="Contact"
        title="Talk to a loan officer"
        lead="Call or WhatsApp us, visit one of our offices in Lusaka and Kitwe, or apply online. We will help you find the loan that fits."
      />
      <section className="section">
        <div className="container">
          <div className="contact-grid">
            <article className="contact-card">
              <span className="contact-icon"><Phone size={24} aria-hidden /></span>
              <h2>Call or WhatsApp</h2>
              {PHONES.map((p) => (
                <div key={p.tel} className="contact-phone">
                  <a className="contact-big" href={`tel:${p.tel}`}>{p.label}</a>
                  <a className="contact-wa" href={p.whatsapp} target="_blank" rel="noopener" aria-label={`WhatsApp ${p.label}`}>
                    <MessageCircle size={16} aria-hidden /> WhatsApp
                  </a>
                </div>
              ))}
              <p>Ask about rates, asset valuations, appointments, or an application you have already sent.</p>
            </article>
            <article className="contact-card">
              <span className="contact-icon"><MapPin size={24} aria-hidden /></span>
              <h2>Visit us</h2>
              <p className="contact-big">{OFFICES_TEXT}</p>
              {info?.address && <p>{info.address}</p>}
              <p>Bring your ID, the item you want to pledge and proof that it is yours. Call ahead and we will tell you the way to the office nearest you.</p>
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
