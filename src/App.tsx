import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import PublicLayout from './landing/PublicLayout.tsx';
import ApplyPage from './landing/pages/Apply.tsx';
import CalculatorPage from './landing/pages/Calculator.tsx';
import ContactPage from './landing/pages/Contact.tsx';
import FaqPage from './landing/pages/Faq.tsx';
import HomePage from './landing/pages/Home.tsx';
import HowItWorksPage from './landing/pages/HowItWorks.tsx';
import LoansPage from './landing/pages/Loans.tsx';
import NotFoundPage from './landing/pages/NotFound.tsx';
import WhatWeAcceptPage from './landing/pages/WhatWeAccept.tsx';

// The admin panel is split into its own bundle so public visitors never download it.
const AdminApp = lazy(() => import('./admin/AdminApp.tsx'));

function Loading() {
  return <div style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}><div className="spinner" aria-label="Loading" /></div>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="loans" element={<LoansPage />} />
        <Route path="calculator" element={<CalculatorPage />} />
        <Route path="how-it-works" element={<HowItWorksPage />} />
        <Route path="what-we-accept" element={<WhatWeAcceptPage />} />
        <Route path="apply" element={<ApplyPage />} />
        <Route path="faq" element={<FaqPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/admin/*" element={<Suspense fallback={<Loading />}><AdminApp /></Suspense>} />
    </Routes>
  );
}
