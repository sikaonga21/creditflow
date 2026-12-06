import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import PageHero from '../PageHero.tsx';

export default function NotFoundPage() {
  return (
    <PageHero name="Page not found" title="We could not find that page" lead="It may have moved, or the link may be mistyped.">
      <div className="hero-ctas">
        <Link to="/" className="btn btn-primary">Back to home</Link>
        <Link to="/apply" className="btn btn-ghost">Apply for a loan <ArrowRight size={18} aria-hidden /></Link>
      </div>
    </PageHero>
  );
}
