import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { IntroOverlay } from './components/IntroOverlay';
import { Screen } from './components/Screen';
import { Toaster } from './components/Toaster';
import { DealView, DealsList, EditDeal, NewDeal } from './pages/Deals';
import Landing from './pages/Landing';
import NotFound from './pages/NotFound';
import Pricing from './pages/Pricing';
import SignIn, { AuthCallback, BillingDone } from './pages/Auth';
import { About, Changelog, Help } from './pages/Info';
import { Privacy, Terms } from './pages/Legal';
import Start from './pages/Start';
import Tour from './pages/Tour';
import { readFirstPage } from './logic/firstPage';
import { useCloud } from './lib/cloud';
import { useDeals } from './store/deals';
import { useOnboarding } from './store/onboarding';
import { useUI } from './store/ui';

// Loaded when opened, so a visitor to the site does not download the charts and the whole app first.
const Join = lazy(() => import('./pages/Join'));
const Lab = lazy(() => import('./pages/Lab'));
const Label = lazy(() => import('./pages/Label'));
const NewSpar = lazy(() => import('./pages/NewSpar'));
const Personas = lazy(() => import('./pages/Personas'));
const ReportView = lazy(() => import('./pages/ReportView'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));
const SharedReport = lazy(() => import('./pages/SharedReport'));
const SparWorkspace = lazy(() => import('./pages/SparWorkspace'));
const SparsList = lazy(() => import('./pages/SparsList'));

const PUBLIC = [/^\/about/, /^\/help/, /^\/changelog/, /^\/$/, /^\/pricing/, /^\/start/, /^\/tour/, /^\/share(\/|$)/, /^\/signin/, /^\/auth\//, /^\/join\//, /^\/billing\//, /^\/terms/, /^\/privacy/, /^\/label/, /^\/lab/];

/** Old addresses keep working after the rename. */
function Moved({ to }: { to: string }) {
  const rest = useParams()['*'];
  const { search } = useLocation();
  return <Navigate to={`${to}${rest ? `/${rest}` : ''}${search}`} replace />;
}

/** Tab titles for the pages that do not set their own. */
const TITLES: [RegExp, string][] = [
  [/^\/deals\/new/, 'New page test'],
  [/^\/deals\/berlin/, 'Example page test'],
  [/^\/deals\/[^/]+\/edit/, 'Edit page test'],
  // An open test puts its own name on the tab.
  [/^\/deals\/?$/, 'Page tests'],
  [/^\/positioning/, 'Positioning'],
  [/^\/buyers/, 'Buyers'],
  [/^\/(reports|share)/, 'Reports'],
  [/^\/settings/, 'Settings'],
  [/^\/lab/, 'The Berlin experiment'],
];

export default function App() {
  const { pathname, hash, key } = useLocation();
  useEffect(() => {
    const t = TITLES.find(([re]) => re.test(pathname))?.[1];
    if (t) document.title = `${t} | Foil`;
    else if (pathname === '/') document.title = 'Foil | Find out who will say no to your page';
  }, [pathname]);
  const inApp = !PUBLIC.some((r) => r.test(pathname));
  const welcomed = useOnboarding((s) => s.welcomed);
  const hasAccount = useCloud((s) => !!s.account);

  // Signed in, but the account was never finished: do that before anything else.
  const unfinished = useCloud((s) => !!s.session && s.needsProfile);
  const nav = useNavigate();
  useEffect(() => {
    if (inApp && unfinished) nav('/start', { replace: true });
  }, [inApp, unfinished, nav]);

  // A new account sees the welcome once, never on top of their own page test. Visitors who came for the example go straight to it.
  useEffect(() => {
    if (inApp && hasAccount && !welcomed && !readFirstPage() && !useDeals.getState().drafts.length) useUI.getState().openIntro();
  }, [inApp, hasAccount, welcomed]);

  // Marketing pages: honour #anchors, otherwise start at the top.
  useEffect(() => {
    if (inApp) return;
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    // A link to a field should leave the visitor ready to type in it.
    if (target instanceof HTMLInputElement) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center' });
    } else if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
    // The key makes a second click on the same link work too.
  }, [pathname, hash, key, inApp]);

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
          <Route path="deals/:id/edit" element={<EditDeal />} />
          <Route path="positioning" element={<SparsList />} />
          <Route path="positioning/new" element={<NewSpar />} />
          <Route path="positioning/:id" element={<SparWorkspace />} />
          <Route path="spars/*" element={<Moved to="/positioning" />} />
          <Route path="personas" element={<Moved to="/buyers" />} />
          <Route path="buyers" element={<Personas />} />
          <Route path="reports" element={<Reports />} />
          <Route path="reports/:id" element={<ReportView />} />
          <Route path="settings" element={<Navigate to="/settings/profile" replace />} />
          <Route path="settings/:tab" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="share" element={<Screen><SharedReport /></Screen>} />
        <Route path="share/:slug" element={<Screen><SharedReport /></Screen>} />
        <Route path="signin" element={<SignIn />} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="join/:token" element={<Screen><Join /></Screen>} />
        <Route path="billing/done" element={<BillingDone />} />
        <Route path="terms" element={<Terms />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="about" element={<About />} />
        <Route path="help" element={<Help />} />
        <Route path="changelog" element={<Changelog />} />
        {import.meta.env.DEV && <Route path="label" element={<Screen><Label /></Screen>} />}
        <Route path="lab" element={<Screen><Lab /></Screen>} />
      </Routes>
      {inApp && <IntroOverlay />}
      <Toaster />
    </>
  );
}
