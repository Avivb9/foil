import { Menu as MenuIcon, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../Logo';
import { cx } from '../ui';
import { useCloud } from '../../lib/cloud';
import { useTestLink } from '../../lib/testLink';

const CREDIT = 'https://avivbraun.com/?utm_source=foil&utm_medium=app&utm_campaign=foil&utm_content=site_footer';
const LINKS = [
  { to: '/#how', label: 'How it works' },
  { to: '/deals/berlin', label: 'Example' },
  { to: '/#evidence', label: 'Why trust it' },
  { to: '/pricing', label: 'Pricing' },
];

export function PrimaryLink({ to, children, className, onClick }: { to: string; children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={cx(
        'press inline-flex h-12 items-center justify-center gap-2 bg-canary-300 px-6 font-display text-[19px] font-bold text-ember-900 hover:bg-white',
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
        'press inline-flex h-12 items-center justify-center gap-2 border-2 border-ember-500 px-6 font-display text-[19px] font-bold text-white hover:border-canary-300 hover:text-canary-300',
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector('a')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      toggle.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  const signedIn = useCloud((s) => !!s.session);
  const testLink = useTestLink();
  const acct = signedIn ? { to: '/deals', label: 'Open your page tests' } : { to: '/signin', label: 'Sign in' };
  return (
    <header className="sticky top-0 z-30 border-b border-ember-700 bg-ember-900/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link to="/" aria-label="Foil home" className="shrink-0">
          <Logo dark />
        </Link>
        <nav aria-label="Site" className="hidden flex-1 items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="px-3 py-2 text-[15px] font-medium text-ember-200 hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <Link to={acct.to} className="px-3 py-2 text-[15px] font-medium text-ember-200 hover:text-white">
            {acct.label}
          </Link>
          <PrimaryLink to={testLink} className="h-10 px-4 text-[18px]">
            Test my page
          </PrimaryLink>
        </div>
        <button
          ref={toggle}
          aria-controls="site-menu"
          className="press ml-auto inline-flex h-10 w-10 items-center justify-center text-white hover:bg-white/10 md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav ref={menu} id="site-menu" aria-label="Site" onBlur={(e) => { if (e.relatedTarget && e.relatedTarget !== toggle.current && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} className="border-t border-ember-700 bg-ember-900 px-5 pb-5 pt-2 md:hidden">
          {LINKS.map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setOpen(false)} className="block border-b border-ember-700 py-3 text-[15px] font-medium text-ember-100">
              {l.label}
            </Link>
          ))}
          <div className="mt-4 flex gap-2">
            <SecondaryLink to={acct.to} className="flex-1">
              {acct.label}
            </SecondaryLink>
            <PrimaryLink to={testLink} onClick={() => setOpen(false)} className="flex-1">
              Test my page
            </PrimaryLink>
          </div>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t-4 border-canary-300 bg-ember-900 text-ember-100">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:px-8 sm:grid-cols-3 md:grid-cols-[1.3fr_1fr_1fr_1fr]">
        <div className="sm:col-span-3 md:col-span-1">
          <Logo dark />
          <p className="mt-4 max-w-xs text-[14px] leading-relaxed text-ember-200">
            Find out who will say no to your page, and what to fix first.
          </p>
        </div>
        <div>
          <p className="font-display text-[19px] font-bold text-white">Product</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/tour">Product tour</Link></li>
            <li><Link className="hover:text-white" to="/deals/berlin">Example result</Link></li>
            <li><Link className="hover:text-white" to="/positioning">Positioning check</Link></li>
            <li><Link className="hover:text-white" to="/pricing">Pricing</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-display text-[19px] font-bold text-white">Evidence</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/lab">The Berlin experiment</Link></li>
            <li><a className="hover:text-white" href="https://github.com/Avivb9/foil">Source and data</a></li>
          </ul>
        </div>
        <div>
          <p className="font-display text-[19px] font-bold text-white">Foil</p>
          <ul className="mt-3 space-y-2 text-[14px]">
            <li><Link className="hover:text-white" to="/help">Help</Link></li>
            <li><Link className="hover:text-white" to="/about">About</Link></li>
            <li><Link className="hover:text-white" to="/changelog">What’s new</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ember-800">
        <p className="mx-auto max-w-6xl px-5 py-5 text-[12.5px] text-ember-300 sm:px-8">
          Made by{' '}
          <a href={CREDIT} className="text-ember-100 underline decoration-ember-400 hover:text-white">
            Aviv Braun
          </a>
          . AI buyers show you where to look. They do not predict a real deal.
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
