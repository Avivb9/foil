import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  BookOpen,
  Check,
  CircleHelp,
  CircleUser,
  CreditCard,
  FileSearch,
  FileText,
  Keyboard,
  LogIn,
  LogOut,
  Menu as MenuIcon,
  MessageCircle,
  MessageSquareWarning,
  Search,
  Settings,
  Target,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { planById } from '../data/pricing';
import { hasInvoices, planSummary, signOut, useCloud } from '../lib/cloud';
import { useTeam } from '../lib/team';
import { relativeTime } from '../logic/format';
import { useApp } from '../store/app';
import { GUIDE, useOnboarding } from '../store/onboarding';
import { toast, useUI } from '../store/ui';
import { CommandPalette } from './CommandPalette';
import { Logo } from './Logo';
import { Screen } from './Screen';
import { Avatar, Kbd, Menu, Modal, cx, modKey, useDialogFocus } from './ui';

const NAV = [
  { to: '/deals', label: 'Page tests', icon: FileSearch },
  { to: '/positioning', label: 'Positioning', icon: Target },
  { to: '/buyers', label: 'Buyers', icon: Users },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings/profile', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const nav = useNavigate();
  const loc = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { shortcutsOpen, setShortcuts, setPalette } = useUI();
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeShortcuts = useCallback(() => setShortcuts(false), [setShortcuts]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    setMenuOpen(false);
  }, [loc.pathname]);

  // single-key shortcuts (ignored while typing or inside a dialog)
  useEffect(() => {
    let pendingG = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      const k = e.key.toLowerCase();
      if (k === '?') setShortcuts(true);
      else if (k === '/') {
        e.preventDefault();
        setPalette(true);
      } else if (k === 'n') nav('/deals/new');
      else if (k === 'g') pendingG = Date.now();
      else if (Date.now() - pendingG < 900) {
        if (k === 'd') nav('/deals');
        if (k === 's') nav('/positioning');
        if (k === 'p') nav('/buyers');
        if (k === 'r') nav('/reports');
        if (k === 'e') nav('/settings/profile');
        pendingG = 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, setShortcuts, setPalette]);

  return (
    <div className="flex h-screen overflow-hidden print:block print:h-auto print:overflow-visible">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="no-print fixed left-3 top-3 z-[120] -translate-y-20 bg-canary-300 px-4 py-2 font-semibold text-ember-900 focus:translate-y-0"
      >
        Skip to content
      </a>
      <aside className="no-print hidden w-60 shrink-0 flex-col overflow-y-auto bg-ember-900 text-ember-200 lg:flex">
        <div className="flex h-14 shrink-0 items-center px-5">
          <Link to="/deals" aria-label="Foil, page tests">
            <Logo dark />
          </Link>
        </div>
        <NavContents />
      </aside>
      <MobileMenu open={menuOpen} onClose={closeMenu} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMenuOpen(true)} menuOpen={menuOpen} />
        <AccountBar />
        <main id="main" ref={mainRef} tabIndex={-1} className="relative flex-1 overflow-y-auto focus:outline-none print:overflow-visible">
          <Screen>
            <Outlet />
          </Screen>
        </main>
      </div>
      <CommandPalette />
      <ShortcutsModal open={shortcutsOpen} onClose={closeShortcuts} />
    </div>
  );
}

// ─── Navigation ────────────────────────────────────────────────────────────

function NavContents({ onPick }: { onPick?: () => void }) {
  const checks = useApp((s) => s.spars.length);
  const reports = useApp((s) => s.reports.length + s.pageReports.length);
  const openIntro = useUI((s) => s.openIntro);
  const loc = useLocation();
  const counts: Record<string, number> = { '/positioning': checks, '/reports': reports };
  const small = 'flex h-11 w-full items-center gap-3 px-2.5 text-[13.5px] text-ember-200 transition-colors hover:bg-white/[0.06] hover:text-white lg:h-9';
  return (
    <>
      <nav className="mt-2 flex-1 space-y-0.5 px-2.5" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => {
          const active = loc.pathname.startsWith(to.startsWith('/settings') ? '/settings' : to);
          return (
            <NavLink
              key={to}
              to={to}
              onClick={onPick}
              aria-current={active ? 'page' : undefined}
              className={cx(
                'relative flex h-12 items-center gap-3 px-2.5 text-[15px] font-medium transition-colors lg:h-10 lg:text-[14px]',
                active ? 'bg-canary-300 text-ember-900' : 'text-ember-200 hover:bg-white/[0.06] hover:text-white',
              )}
            >
              <span className="flex h-5 w-5 items-center justify-center">
                <Icon className="h-[17px] w-[17px]" aria-hidden />
              </span>
              <span className="flex-1">{label}</span>
              {!!counts[to] && <span className="text-xs font-semibold tabular-nums opacity-70">{counts[to]}</span>}
            </NavLink>
          );
        })}
      </nav>
      <div className="space-y-1 p-3">
        <GuideCard onPick={onPick} />
        <button
          onClick={() => {
            onPick?.();
            openIntro();
          }}
          className={small}
        >
          <BookOpen className="h-4 w-4" aria-hidden /> Getting started
        </button>
        <Link to="/help" className={small}>
          <CircleHelp className="h-4 w-4" aria-hidden /> Help
        </Link>
      </div>
    </>
  );
}

/** Phones and tablets: a labelled menu instead of a strip of icons. */
function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="no-print fixed inset-0 z-[75] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="absolute inset-0 bg-ember-900/50" onClick={onClose} />
          <motion.div
            ref={ref}
            id="app-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ x: -32 }}
            animate={{ x: 0 }}
            exit={{ x: -32 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="relative flex h-full w-[min(300px,85vw)] flex-col overflow-y-auto bg-ember-900 text-ember-200 shadow-lift"
          >
            <div className="flex h-14 shrink-0 items-center justify-between pl-5 pr-2">
              <Logo dark />
              <button onClick={onClose} aria-label="Close menu" className="flex h-11 w-11 items-center justify-center text-ember-200 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavContents onPick={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function GuideCard({ onPick }: { onPick?: () => void }) {
  const done = useOnboarding((s) => s.done);
  const hidden = useOnboarding((s) => s.guideHidden);
  const hide = useOnboarding((s) => s.hideGuide);
  if (hidden) return null;
  const count = GUIDE.filter((g) => done.includes(g.id)).length;
  const next = GUIDE.find((g) => !done.includes(g.id));
  return (
    <div className="border-l-4 border-canary-300 bg-ember-800 p-3 text-ember-100">
      <div className="flex items-center justify-between">
        <p className="font-display text-[17px] font-bold text-canary-300">Get started</p>
        <button onClick={() => hide(true)} aria-label="Hide the get started list" className="-m-1 flex h-7 w-7 items-center justify-center text-ember-200 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ol className="mt-2 space-y-1">
        {GUIDE.map((g, i) => {
          const ok = done.includes(g.id);
          return (
            <li key={g.id}>
              <Link to={g.to} onClick={onPick} className={cx('flex items-start gap-2 px-1 py-1.5 text-[13px] leading-snug hover:bg-white/[0.06] lg:py-1', g === next ? 'font-semibold text-white' : 'text-ember-200')}>
                <span className={cx('mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border text-[12px]', ok ? 'border-canary-300 bg-canary-300 text-ember-900' : 'border-ember-300 text-ember-100')}>
                  {ok ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
                </span>
                <span>
                  {g.title}
                  {ok && <span className="sr-only"> (done)</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[12px] text-ember-200">{count === GUIDE.length ? 'All done.' : `${count} of ${GUIDE.length} done`}</p>
    </div>
  );
}

// ─── Topbar ────────────────────────────────────────────────────────────────

/** One line under the top bar: example-data note, trial countdown or a billing problem. */
function AccountBar() {
  const { ready, session, account } = useCloud();
  const { pathname } = useLocation();
  if (!ready) return null;
  let tone: 'info' | 'warn' | 'ok' = 'info';
  let text: string;
  let action: { label: string; to: string };
  if (!session) {
    // The page itself asks for the address there, so a second invitation would only repeat it.
    if (pathname === '/deals/new') return null;
    text = 'You’re looking at example data.';
    action = { label: 'Test your own page', to: '/deals/new' };
  } else {
    // The billing page says the same, with the buttons.
    if (pathname === '/settings/billing') return null;
    const sum = planSummary(account, (id) => planById(id)?.name ?? id);
    if (!sum) return null;
    tone = sum.tone;
    text = sum.text;
    action = { label: account && hasInvoices(account) ? 'Open billing' : 'See plans', to: '/settings/billing' };
  }
  return (
    <div
      role="status"
      className={cx(
        'no-print flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b px-4 py-2 text-center text-[13px]',
        tone === 'warn' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-ember-100 bg-canary-50 text-sand-800',
      )}
    >
      <span>{text}</span>
      <Link to={action.to} className="font-semibold text-ember-700 underline underline-offset-4">
        {action.label}
      </Link>
    </div>
  );
}

function Topbar({ onMenu, menuOpen }: { onMenu: () => void; menuOpen: boolean }) {
  const saved = useApp((s) => s.workspaceName);
  const profileName = useApp((s) => s.profile.name);
  const session = useCloud((s) => s.session);
  const account = useCloud((s) => s.account);
  const name = profileName || account?.name || 'Guest';
  const team = useTeam((s) => s.team?.name);
  const place = session ? team || saved || account?.company || 'Your account' : 'Example data';
  // Someone who was invited works on the team's plan, so "Free plan" would only make them wonder.
  const plan = account ? team && account.effective === 'free' ? 'Team member' : `${planById(account.effective)?.name ?? 'Free'} plan` : 'Not signed in';
  const setPalette = useUI((s) => s.setPalette);
  const openIntro = useUI((s) => s.openIntro);
  const setShortcuts = useUI((s) => s.setShortcuts);
  const nav = useNavigate();

  return (
    <header className="no-print flex h-14 shrink-0 items-center gap-1.5 border-b border-sand-200/80 bg-white px-2 sm:gap-3 sm:px-6">
      <button
        onClick={onMenu}
        aria-label="Open menu"
        aria-expanded={menuOpen}
        aria-controls="app-menu"
        className="flex h-11 items-center gap-2 px-2.5 text-[14px] font-semibold text-ember-900 hover:bg-sand-200/60 lg:hidden"
      >
        <MenuIcon className="h-5 w-5" aria-hidden /> Menu
      </button>
      <p className="hidden max-w-[220px] truncate text-sm font-semibold text-sand-900 lg:block">{place}</p>

      <button
        onClick={() => setPalette(true)}
        className="flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-[3px] text-left text-sm text-sand-600 transition hover:bg-sand-100 md:h-9 md:w-full md:max-w-sm md:justify-start md:border md:border-sand-200 md:px-3 md:hover:border-sand-300 md:hover:bg-white"
        aria-label="Search"
      >
        <Search className="h-[18px] w-[18px] md:h-4 md:w-4" aria-hidden />
        <span className="hidden flex-1 md:block">Search tests, checks and reports</span>
        <span className="hidden items-center gap-0.5 md:flex">
          <Kbd>{modKey}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>

      <div className="ml-auto flex items-center gap-1.5">
        <NotificationBell />
        <Menu
          align="right"
          width="w-64"
          header={
            <div className="flex items-center gap-3 border-b border-sand-200/80 px-2.5 pb-3 pt-2">
              <Avatar name={name} size={36} color="#213588" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-sand-900">{name}</p>
                <p className="truncate text-xs text-sand-600">{session?.user.email ?? 'Not signed in'}</p>
              </div>
            </div>
          }
          trigger={({ toggle, open }) => (
            <button onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" className="flex min-h-[44px] items-center gap-2 rounded-[3px] p-1 pr-2 transition hover:bg-sand-200/60">
              <Avatar name={name} size={28} color="#213588" />
              <span className="hidden text-left leading-tight lg:block">
                <span className="block max-w-[160px] truncate text-[13px] font-semibold text-sand-900">{name}</span>
                <span className="block text-[12px] text-sand-600">{plan}</span>
              </span>
            </button>
          )}
          items={[
            { label: 'Profile', icon: <CircleUser className="h-4 w-4" />, onSelect: () => nav('/settings/profile') },
            { label: 'Plan and billing', icon: <CreditCard className="h-4 w-4" />, onSelect: () => nav('/settings/billing') },
            { label: 'Keyboard shortcuts', icon: <Keyboard className="h-4 w-4" />, hint: '?', onSelect: () => setShortcuts(true) },
            { label: 'Getting started', icon: <BookOpen className="h-4 w-4" />, onSelect: openIntro },
            { label: 'Help', icon: <CircleHelp className="h-4 w-4" />, onSelect: () => nav('/help') },
            { divider: true, label: '' },
            session
              ? { label: 'Sign out', icon: <LogOut className="h-4 w-4" />, onSelect: () => void signOut() }
              : { label: 'Sign in', icon: <LogIn className="h-4 w-4" />, onSelect: () => nav('/signin') },
          ]}
        />
      </div>
    </header>
  );
}

const NOTIF_ICONS: Record<string, ReactNode> = {
  score: <TrendingUp className="h-3.5 w-3.5" />,
  objection: <MessageSquareWarning className="h-3.5 w-3.5" />,
  comment: <MessageCircle className="h-3.5 w-3.5" />,
  team: <Users className="h-3.5 w-3.5" />,
};

function NotificationBell() {
  const notifications = useApp((s) => s.notifications);
  const markRead = useApp((s) => s.markNotificationRead);
  const markAll = useApp((s) => s.markAllNotificationsRead);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const nav = useNavigate();
  const unread = notifications.filter((n) => !n.read).length;
  const inTeam = useTeam((s) => !!s.team);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div
      className="relative"
      ref={ref}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={button}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative flex h-11 w-11 items-center justify-center rounded-[3px] text-sand-600 transition hover:bg-sand-200/60 hover:text-sand-900"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ember-700 px-1 text-[12px] font-bold text-white ring-2 ring-white">{unread}</span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-x-3 top-14 z-50 overflow-hidden rounded-[3px] border border-sand-200 bg-white shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-[360px]"
          >
            <div className="flex items-center justify-between border-b border-sand-200/80 px-4 py-3">
              <p className="text-sm font-semibold">Notifications</p>
              {unread > 0 && (
                <button
                  onClick={() => {
                    markAll();
                    toast({ title: 'All marked as read', tone: 'success' });
                  }}
                  className="text-[13px] font-medium text-ember-700 underline underline-offset-4"
                >
                  Mark all as read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="px-4 py-6 text-[13.5px] leading-relaxed text-sand-700">Nothing yet. You get a note here when a positioning check finds a deal-breaker{inTeam ? ', and when a teammate comments or shares a page test' : ''}.</p>
            ) : (
              <ul className="max-h-[380px] overflow-y-auto">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => {
                        markRead(n.id);
                        setOpen(false);
                        nav(n.href);
                      }}
                      className="flex w-full gap-3 border-b border-sand-100 px-4 py-3 text-left transition last:border-0 hover:bg-sand-50"
                    >
                      <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', n.read ? 'bg-sand-100 text-sand-500' : 'bg-ember-100 text-ember-600')}>{NOTIF_ICONS[n.kind] ?? NOTIF_ICONS.score}</span>
                      <span className="min-w-0 flex-1">
                        <span className={cx('block text-[13.5px]', n.read ? 'text-sand-700' : 'font-semibold text-sand-900')}>{n.title}</span>
                        <span className="mt-0.5 line-clamp-2 block text-[13px] text-sand-600">{n.body}</span>
                        <span className="mt-1 block text-[12px] text-sand-500">{relativeTime(n.at)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: [string, ReactNode][] = [
    ['Search', <><Kbd>{modKey}</Kbd><Kbd>K</Kbd></>],
    ['Search', <Kbd>/</Kbd>],
    ['New page test', <Kbd>N</Kbd>],
    ['Go to page tests', <><Kbd>G</Kbd><Kbd>D</Kbd></>],
    ['Go to positioning', <><Kbd>G</Kbd><Kbd>S</Kbd></>],
    ['Go to buyers', <><Kbd>G</Kbd><Kbd>P</Kbd></>],
    ['Go to reports', <><Kbd>G</Kbd><Kbd>R</Kbd></>],
    ['Go to settings', <><Kbd>G</Kbd><Kbd>E</Kbd></>],
    ['Run a positioning check', <><Kbd>{modKey}</Kbd><Kbd>↵</Kbd></>],
    ['Show this list', <Kbd>?</Kbd>],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts" width="max-w-md">
      <ul className="divide-y divide-sand-200/70 pb-2">
        {rows.map(([label, keys], i) => (
          <li key={i} className="flex items-center justify-between py-2.5 text-sm text-sand-700">
            {label}
            <span className="flex gap-1">{keys}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
