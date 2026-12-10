import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { IntroOverlay } from './components/IntroOverlay';
import { Toaster } from './components/Toaster';
import { DealView, DealsList, NewDeal } from './pages/Deals';
import Lab from './pages/Lab';
import Label from './pages/Label';
import Landing from './pages/Landing';
import NewSpar from './pages/NewSpar';
import NotFound from './pages/NotFound';
import Personas from './pages/Personas';
import Pricing from './pages/Pricing';
import ReportView from './pages/ReportView';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import SharedReport from './pages/SharedReport';
import SignIn, { AuthCallback, BillingDone } from './pages/Auth';
import { Privacy, Terms } from './pages/Legal';
import SparWorkspace from './pages/SparWorkspace';
import SparsList from './pages/SparsList';
import Start from './pages/Start';
import Tour from './pages/Tour';
import { useOnboarding } from './store/onboarding';
import { useUI } from './store/ui';

const PUBLIC = [/^\/$/, /^\/pricing/, /^\/start/, /^\/tour/, /^\/share\//, /^\/signin/, /^\/auth\//, /^\/billing\//, /^\/terms/, /^\/privacy/, /^\/label/, /^\/lab/];

export default function App() {
  const { pathname, hash } = useLocation();
  const inApp = !PUBLIC.some((r) => r.test(pathname));
  const welcomed = useOnboarding((s) => s.welcomed);

  // First visit inside the app opens the welcome memo once.
  useEffect(() => {
    if (inApp && !welcomed) useUI.getState().openIntro();
  }, [inApp, welcomed]);

  // Marketing pages: honour #anchors, otherwise start at the top.
  useEffect(() => {
    if (inApp) return;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [pathname, hash, inApp]);

  return (
    <>
      <Routes>
        <Route index element={<Landing />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="start" element={<Start />} />
        <Route path="tour" element={<Tour />} />
        <Route element={<AppShell />}>
          <Route path="deals" element={<DealsList />} />
          <Route path="deals/new" element={<NewDeal />} />
          <Route path="deals/:id" element={<DealView />} />
          <Route path="spars" element={<SparsList />} />
          <Route path="spars/new" element={<NewSpar />} />
          <Route path="spars/:id" element={<SparWorkspace />} />
          <Route path="personas" element={<Personas />} />
          <Route path="reports" element={<Reports />} />
          <Route path="reports/:id" element={<ReportView />} />
          <Route path="settings" element={<Navigate to="/settings/profile" replace />} />
          <Route path="settings/:tab" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="share/:slug" element={<SharedReport />} />
        <Route path="signin" element={<SignIn />} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="billing/done" element={<BillingDone />} />
        <Route path="terms" element={<Terms />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="label" element={<Label />} />
        <Route path="lab" element={<Lab />} />
      </Routes>
      {inApp && <IntroOverlay />}
      <Toaster />
    </>
  );
}
