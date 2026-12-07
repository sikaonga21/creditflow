import { Menu, Phone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { PHONES } from './contact.ts';

export const PAGES = [
  { to: '/loans', label: 'Loans' },
  { to: '/calculator', label: 'Calculator' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/what-we-accept', label: 'What we accept' },
  { to: '/faq', label: 'FAQ' },
  { to: '/contact', label: 'Contact' },
];

export default function Header() {
  const phone = PHONES[0];
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header${scrolled ? ' scrolled' : ''}`}>
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="CreditFlow home">
          <img src="/brand/logo.png" alt="CreditFlow: Seamless Financial Solutions" width={150} height={50} />
        </Link>
        <nav className={`site-nav${open ? ' open' : ''}`} aria-label="Main">
          {PAGES.map((p) => <NavLink key={p.to} to={p.to}>{p.label}</NavLink>)}
          <Link to="/apply" className="btn btn-primary nav-cta">Apply now</Link>
        </nav>
        <div className="header-actions">
          <a className="header-phone" href={`tel:${phone.tel}`}>
            <Phone size={16} aria-hidden /> <span>{phone.label}</span>
          </a>
          <Link to="/apply" className="btn btn-primary btn-sm header-cta">Apply now</Link>
          <button
            type="button"
            className="btn btn-ghost btn-icon menu-toggle"
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
