import { X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions, badge }: { title: string; subtitle?: ReactNode; actions?: ReactNode; badge?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title} {badge}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className = '', pad = true }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="panel-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="panel-actions">{actions}</div>}
        </header>
      )}
      <div className={pad ? 'panel-body' : ''}>{children}</div>
    </section>
  );
}

export function StatTile({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'bad' | 'good' | 'warn' }) {
  return (
    <div className={`stat-tile${tone ? ` tone-${tone}` : ''}`}>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      {hint && <p className="stat-hint">{hint}</p>}
    </div>
  );
}

/** Two-column label/value list for record details. */
export function Facts({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={`facts cols-${cols}`}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v === null || v === undefined || v === '' ? <span className="muted">–</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EmptyState({ icon, title, text }: { icon?: ReactNode; title: string; text?: ReactNode }) {
  return (
    <div className="empty-state">
      {icon}
      <p className="empty-title">{title}</p>
      {text && <p className="muted">{text}</p>}
    </div>
  );
}

export function Drawer({ title, subtitle, onClose, children, footer, wide }: {
  title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className={`drawer${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close" autoFocus><X size={18} /></button>
        </header>
        <div className="drawer-body">{children}</div>
        {footer && <footer className="drawer-foot">{footer}</footer>}
      </aside>
    </div>
  );
}

/** Horizontal meter for a 0–1 share, labelled with its value (never colour alone). */
export function Meter({ value, label }: { value: number; label: string }) {
  const w = Math.max(0, Math.min(1, value));
  return (
    <span className="meter" title={label}>
      <span className="meter-track"><span className="meter-fill" style={{ width: `${w * 100}%` }} /></span>
      <span className="meter-label num">{label}</span>
    </span>
  );
}
