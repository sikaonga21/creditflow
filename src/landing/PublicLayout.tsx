import { createContext, useContext, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import type { PublicInfo } from '../../shared/types.ts';
import { api } from '../lib/api.ts';
import '../styles/landing.css';
import CtaBand from './CtaBand.tsx';
import Footer from './Footer.tsx';
import Header from './Header.tsx';

export type InfoState = { status: 'loading' } | { status: 'ready'; info: PublicInfo } | { status: 'error' };

const InfoCtx = createContext<InfoState>({ status: 'loading' });

/** Products, rates and contact details from the workbook, loaded once for every public page. */
export const usePublicInfo = (): InfoState => useContext(InfoCtx);
export const useInfo = (): PublicInfo | null => {
  const s = useContext(InfoCtx);
  return s.status === 'ready' ? s.info : null;
};

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | CreditFlow Financial Services` : 'CreditFlow Financial Services | Collateral-based loans in Zambia';
  }, [title]);
}

export default function PublicLayout() {
  const [state, setState] = useState<InfoState>({ status: 'loading' });
  const { pathname } = useLocation();

  useEffect(() => {
    api<PublicInfo>('/api/public/info')
      .then((info) => setState({ status: 'ready', info }))
      .catch(() => setState({ status: 'error' }));
  }, []);

  // New page: start at the top.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);

  const info = state.status === 'ready' ? state.info : null;
  return (
    <InfoCtx.Provider value={state}>
      <div className="landing">
        <a href="#main" className="skip-link">Skip to content</a>
        <Header phone={info?.phone ?? ''} />
        <main id="main">
          <Outlet />
        </main>
        {pathname !== '/apply' && <CtaBand phone={info?.phone ?? ''} />}
        <Footer info={info} />
      </div>
    </InfoCtx.Provider>
  );
}
