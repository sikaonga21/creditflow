import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { usePageTitle } from './PublicLayout.tsx';

/** Title band at the top of every inner page; also sets the browser tab title. */
export default function PageHero({ name, title, lead, children }: { name: string; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  usePageTitle(name);
  return (
    <section className="page-hero">
      <svg className="hero-flow" viewBox="0 0 1440 320" preserveAspectRatio="none" aria-hidden>
        <path d="M-40 300 C 300 300, 620 322, 920 240 S 1300 100, 1500 120" />
        <path d="M-40 318 C 320 318, 660 340, 960 272 S 1320 150, 1500 172" />
      </svg>
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <ChevronRight size={14} aria-hidden />
          <span aria-current="page">{name}</span>
        </nav>
        <h1>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
        {children}
      </div>
    </section>
  );
}
