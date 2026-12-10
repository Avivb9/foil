import { Menu as MenuIcon, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../Logo';
import { cx } from '../ui';
import { useCloud } from '../../lib/cloud';

const CREDIT = 'https://avivbraun.com/?utm_source=foil&utm_medium=app&utm_campaign=portfolio&utm_content=site_footer';
const LINKS = [
  { to: '/tour', label: 'Tour' },
  { to: '/#how', label: 'How it works' },
  { to: '/#evidence', label: 'Evidence' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/lab', label: 'The experiment' },
];

export function PrimaryLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={cx(
        'press inline-flex h-11 items-center justify-center gap-2 rounded-[3px] bg-ember-700 px-5 text-[15px] font-semibold text-white shadow-card hover:bg-ember-800',
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function SecondaryLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={cx(
        'press inline-flex h-11 items-center justify-center gap-2 rounded-[3px] border border-ember-700 bg-white px-5 text-[15px] font-semibold text-ember-700 hover:bg-ember-50',
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const signedIn = useCloud((s) => !!s.session);
  const acct = signedIn ? { to: '/deals', label: 'Open your deals' } : { to: '/signin', label: 'Sign in' };
  return (
    <header className="sticky top-0 z-30 border-b-2 border-ember-700 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link to="/" aria-label="Foil home" className="shrink-0">
          <Logo />
        </Link>
        <nav aria-label="Site" className="hidden flex-1 items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="rounded-[3px] px-3 py-2 text-[14px] font-medium text-ember-800 hover:bg-ember-50">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <Link to={acct.to} className="rounded-[3px] px-3 py-2 text-[14px] font-medium text-ember-800 hover:bg-ember-50">
            {acct.label}
          </Link>
          <PrimaryLink to="/start?plan=pmm" className="h-10 px-4 text-[14px]">
            Start free trial
          </PrimaryLink>
        </div>
        <button
          className="press ml-auto inline-flex h-10 w-10 items-center justify-center rounded-[3px] text-ember-800 hover:bg-ember-50 md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav aria-label="Site" className="border-t border-ember-200 bg-white px-5 pb-5 pt-2 md:hidden">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block border-b border-ember-100 py-3 text-[15px] font-medium text-ember-800">
              {l.label}
            </Link>
          ))}
          <div className="mt-4 flex gap-2">
            <SecondaryLink to={acct.to} className="flex-1">
              {acct.label}
            </SecondaryLink>
            <PrimaryLink to="/start?plan=pmm" className="flex-1">
              Start free trial
            </PrimaryLink>
          </div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-ember-900 text-ember-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <Logo dark />
          <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-ember-200">
            A rehearsal for the buying committee. It tells you who blocks the deal before sales does.
          </p>
        </div>
        <div>
          <p className="form-title text-[12px] text-white">Product</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/tour">Product tour</Link></li>
            <li><Link className="hover:text-white" to="/deals/berlin">Sample deal</Link></li>
            <li><Link className="hover:text-white" to="/spars">Positioning spar</Link></li>
            <li><Link className="hover:text-white" to="/pricing">Pricing</Link></li>
          </ul>
        </div>
        <div>
          <p className="form-title text-[12px] text-white">Evidence</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/lab">The Berlin experiment</Link></li>
            <li><a className="hover:text-white" href="https://github.com/Avivb9/foil">Source and data</a></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ember-800">
        <p className="mx-auto max-w-6xl px-5 py-5 text-[12.5px] text-ember-300 sm:px-8">
          Foil, by{' '}
          <a href={CREDIT} className="text-ember-100 underline decoration-ember-400 hover:text-white">
            Aviv Braun
          </a>
          . Simulated committees are a rehearsal, not a forecast.
          <span className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            <Link className="hover:text-white" to="/terms">Terms</Link>
            <Link className="hover:text-white" to="/privacy">Privacy</Link>
            <a className="hover:text-white" href="mailto:hello@avivbraun.com">Contact</a>
          </span>
        </p>
      </div>
    </footer>
  );
}
