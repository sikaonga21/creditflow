import { LockKeyhole, MapPin, Phone } from 'lucide-react';
import { Link } from 'react-router';
import type { PublicInfo } from '../../shared/types.ts';
import { PAGES } from './Header.tsx';

export default function Footer({ info }: { info: PublicInfo | null }) {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link to="/" className="footer-logo" aria-label="CreditFlow home">
            <img src="/brand/mark.png" alt="" width={44} height={48} />
            <span><b>Credit</b><em>Flow</em></span>
          </Link>
          <p>Seamless financial solutions. Collateral-based lending in Zambia.</p>
          {info?.licenceNumber && <p className="licence">Money-lender licence {info.licenceNumber}</p>}
        </div>
        <div>
          <h3>Visit us</h3>
          <p className="footer-line"><MapPin size={16} aria-hidden /> {info?.address || 'Lusaka, Zambia'}</p>
          {info?.phone && <p className="footer-line"><Phone size={16} aria-hidden /> <a href={`tel:${info.phone}`}>{info.phone}</a></p>}
        </div>
        <div>
          <h3>Explore</h3>
          <ul className="footer-links">
            {PAGES.map((p) => <li key={p.to}><Link to={p.to}>{p.label}</Link></li>)}
            <li><Link to="/apply">Apply now</Link></li>
          </ul>
        </div>
      </div>
      <div className="container footer-bottom">
        <p>© {new Date().getFullYear()} {info?.businessName ?? 'CreditFlow Financial Services'}. All rights reserved.</p>
        <Link to="/admin" className="staff-link"><LockKeyhole size={14} aria-hidden /> Staff sign-in</Link>
      </div>
    </footer>
  );
}
