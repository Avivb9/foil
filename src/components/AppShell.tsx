import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  BookOpen,
  Check,
  ChevronsUpDown,
  CircleUser,
  FileText,
  Keyboard,
  LayoutList,
  LogOut,
  MessageSquareWarning,
  Plus,
  Search,
  Settings,
  Share2,
  TrendingUp,
  UserPlus,
  Users,
  Mail,
  Stamp,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { relativeTime } from '../logic/format';
import { useApp } from '../store/app';
import { planById } from '../data/pricing';
import { planSummary, signOut, useCloud } from '../lib/cloud';
import { toast, useUI } from '../store/ui';
import { GUIDE, useOnboarding } from '../store/onboarding';
import { CommandPalette } from './CommandPalette';
import { Logo, LogoMark } from './Logo';
import { Avatar, Button, Field, Kbd, Menu, Modal, cx, modKey } from './ui';

const NAV = [
  { to: '/deals', label: 'Deals', icon: Stamp },
  { to: '/spars', label: 'Positioning spars', icon: LayoutList },
  { to: '/personas', label: 'Personas', icon: Users },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const nav = useNavigate();
  const loc = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const { shortcutsOpen, setShortcuts, setPalette } = useUI();

  // scroll to top on navigation
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
    if (loc.pathname.startsWith('/spars')) useOnboarding.getState().complete('spar');
  }, [loc.pathname]);

  // single-key shortcuts (ignored while typing)
  useEffect(() => {
    let pendingG = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (useUI.getState().introOpen || useUI.getState().paletteOpen) return;
      const k = e.key.toLowerCase();
      if (k === '?') setShortcuts(true);
      else if (k === '/') {
        e.preventDefault();
        setPalette(true);
      } else if (k === 'n') nav('/deals/new');
      else if (k === 'g') pendingG = Date.now();
      else if (Date.now() - pendingG < 900) {
        if (k === 'd') nav('/deals');
        if (k === 's') nav('/spars');
        if (k === 'p') nav('/personas');
        if (k === 'r') nav('/reports');
        if (k === 'e') nav('/settings/profile');
        pendingG = 0;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav, setShortcuts, setPalette]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <AccountBar />
        <main ref={mainRef} className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
      <CommandPalette />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcuts(false)} />
    </div>
  );
}

// ─── Sidebar ───────────────────────────────────────────────────────────────

function Sidebar() {
  const sparCount = useApp((s) => s.spars.length);
  const reportCount = useApp((s) => s.reports.length);
  const openIntro = useUI((s) => s.openIntro);
  const loc = useLocation();

  return (
    <aside className="no-print flex w-[68px] shrink-0 flex-col border-r border-ember-200 bg-[#f3f5fb] text-sand-600 lg:w-60">
      <div className="flex h-14 items-center px-4 lg:px-5">
        <span className="hidden lg:block">
          <Logo />
        </span>
        <span className="lg:hidden">
          <LogoMark />
        </span>
      </div>
      <nav className="mt-2 flex-1 space-y-0.5 px-2.5" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => {
          const settingsActive = to === '/settings' && loc.pathname.startsWith('/settings');
          return (
            <NavLink
              key={to}
              to={to === '/settings' ? '/settings/profile' : to}
              title={label}
              className={({ isActive }) => {
                const active = isActive || settingsActive;
                return cx(
                  'group relative flex h-9 items-center justify-center gap-3 rounded-[2px] px-2.5 text-[13.5px] font-medium transition-colors lg:justify-start',
                  active ? 'bg-white text-ember-800 shadow-card ring-1 ring-ember-200 before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:bg-stamp-red' : 'text-sand-700 hover:bg-ember-50 hover:text-ember-800',
                );
              }}
            >
              {() => {
                return (
                  <>
                    
                    <span className="flex h-5 w-5 items-center justify-center">
                      <Icon className="h-[17px] w-[17px]" />
                    </span>
                    <span className="hidden flex-1 lg:block">{label}</span>
                    {to === '/spars' && <span className="hidden text-xs tabular-nums text-sand-500 lg:block">{sparCount}</span>}
                    {to === '/reports' && <span className="hidden text-xs tabular-nums text-sand-500 lg:block">{reportCount}</span>}
                  </>
                );
              }}
            </NavLink>
          );
        })}
      </nav>

      <div className="space-y-2 p-3">
        <GuideCard />
        <button
          onClick={openIntro}
          title="Getting started"
          className="flex h-9 w-full items-center justify-center gap-3 rounded-[2px] px-2.5 text-[13px] text-sand-700 transition-colors hover:bg-ember-50 hover:text-ember-800 lg:justify-start"
        >
          <BookOpen className="h-4 w-4" />
          <span className="hidden lg:block">Getting started</span>
        </button>
      </div>
    </aside>
  );
}

function GuideCard() {
  const done = useOnboarding((s) => s.done);
  const hidden = useOnboarding((s) => s.guideHidden);
  const hide = useOnboarding((s) => s.hideGuide);
  if (hidden) return null;
  const count = GUIDE.filter((g) => done.includes(g.id)).length;
  const next = GUIDE.find((g) => !done.includes(g.id));
  return (
    <div className="hidden rounded-[2px] border border-canary-400 bg-canary-50 p-3 lg:block">
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ember-800">Getting started</p>
        <button onClick={() => hide(true)} aria-label="Hide getting started" className="rounded-[2px] p-0.5 text-sand-500 hover:text-sand-900">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <ol className="mt-2 space-y-1">
        {GUIDE.map((g, i) => {
          const ok = done.includes(g.id);
          return (
            <li key={g.id}>
              <NavLink to={g.to} className={cx('flex items-start gap-2 rounded-[2px] px-1 py-1 text-[12.5px] leading-snug hover:bg-canary-100', ok ? 'text-sand-500 line-through decoration-sand-400' : g === next ? 'font-semibold text-sand-900' : 'text-sand-700')}>
                <span className={cx('mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border text-[10px] no-underline', ok ? 'border-stamp-green bg-stamp-green text-white' : 'border-ember-400 text-ember-700')}>
                  {ok ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                {g.title}
              </NavLink>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[11.5px] text-sand-600">{count === GUIDE.length ? 'All done. Write your own deal brief next.' : `${count} of ${GUIDE.length} done`}</p>
    </div>
  );
}

// ─── Topbar ────────────────────────────────────────────────────────────────

/** One line under the top bar: sample-mode nudge, trial countdown or a billing problem. */
function AccountBar() {
  const nav = useNavigate();
  const { ready, session, account } = useCloud();
  if (!ready) return null;
  let tone: 'info' | 'warn' | 'ok' = 'info';
  let text: string;
  let action: { label: string; to: string };
  if (!session) {
    text = 'You’re exploring the sample workspace. Committee runs on your own pages start with a free trial.';
    action = { label: 'Start free trial', to: '/start?plan=pmm' };
  } else {
    const sum = planSummary(account, (id) => planById(id)?.name ?? id);
    if (!sum) return null;
    tone = sum.tone;
    text = sum.text;
    action = { label: account?.hasBilling ? 'Open billing' : 'Choose a plan', to: '/settings/billing' };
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
      <button onClick={() => nav(action.to)} className="font-semibold text-ember-700 underline underline-offset-4">
        {action.label}
      </button>
    </div>
  );
}

function Topbar() {
  const sampleWorkspace = useApp((s) => s.workspaceName);
  const localProfile = useApp((s) => s.profile);
  const session = useCloud((s) => s.session);
  const account = useCloud((s) => s.account);
  const workspaceName = account ? account.company || `${account.name.split(' ')[0]}’s desk` : sampleWorkspace;
  const profile = account
    ? { ...localProfile, name: account.name || localProfile.name, title: `${planById(account.effective)?.name ?? 'Free'} plan` }
    : { ...localProfile, title: 'Exploring the sample' };
  const setPalette = useUI((s) => s.setPalette);
  const openIntro = useUI((s) => s.openIntro);
  const setShortcuts = useUI((s) => s.setShortcuts);
  const nav = useNavigate();
  const [createWs, setCreateWs] = useState(false);

  return (
    <header className="no-print flex h-14 shrink-0 items-center gap-3 border-b border-sand-200/80 bg-white px-4 sm:px-6">
      <Menu
        width="w-64"
        trigger={({ toggle, open }) => (
          <button onClick={toggle} aria-expanded={open} className="flex h-9 items-center gap-2 rounded-[3px] px-2 transition hover:bg-sand-200/60">
            <span className="flex h-6 w-6 items-center justify-center rounded-[2px] bg-ember-700 text-[11px] font-bold text-white">
              {workspaceName.charAt(0)}
            </span>
            <span className="text-sm font-semibold text-sand-900">{workspaceName}</span>
            <ChevronsUpDown className="h-3.5 w-3.5 text-sand-400" />
          </button>
        )}
        items={[
          { label: 'Workspaces', heading: true },
          { label: workspaceName, icon: <Check className="h-4 w-4 text-ember-500" />, hint: 'Current', onSelect: () => toast({ title: `You’re already in ${workspaceName}` }) },
          { divider: true, label: '' },
          { label: 'Workspace settings', icon: <Settings className="h-4 w-4" />, onSelect: () => nav('/settings/workspace') },
          { label: 'Invite teammates', icon: <UserPlus className="h-4 w-4" />, onSelect: () => nav('/settings/workspace?invite=1') },
          { label: 'Create workspace', icon: <Plus className="h-4 w-4" />, onSelect: () => setCreateWs(true) },
        ]}
      />

      <button
        onClick={() => setPalette(true)}
        className="ml-1 flex h-9 w-full max-w-sm items-center gap-2 rounded-[3px] border border-sand-200 bg-white/70 px-3 text-left text-sm text-sand-400 transition hover:border-sand-300 hover:bg-white"
        aria-label="Search"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1">Search deals, spars, reports…</span>
        <span className="hidden items-center gap-0.5 sm:flex">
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
              <Avatar name={profile.name} size={36} color="#213588" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-sand-900">{profile.name}</p>
                <p className="truncate text-xs text-sand-500">{session?.user.email ?? 'Not signed in'}</p>
              </div>
            </div>
          }
          trigger={({ toggle, open }) => (
            <button onClick={toggle} aria-expanded={open} aria-label="User menu" className="flex items-center gap-2 rounded-[3px] p-1 pr-2 transition hover:bg-sand-200/60">
              <Avatar name={profile.name} size={28} color="#213588" />
              <span className="hidden text-left leading-tight lg:block">
                <span className="block text-[13px] font-semibold text-sand-900">{profile.name}</span>
                <span className="block text-[11px] text-sand-500">{profile.title}</span>
              </span>
            </button>
          )}
          items={[
            { label: 'Profile', icon: <CircleUser className="h-4 w-4" />, onSelect: () => nav('/settings/profile') },
            { label: 'Plan and billing', icon: <Settings className="h-4 w-4" />, onSelect: () => nav('/settings/billing') },
            { label: 'Keyboard shortcuts', icon: <Keyboard className="h-4 w-4" />, hint: '?', onSelect: () => setShortcuts(true) },
            { label: 'Getting started', icon: <BookOpen className="h-4 w-4" />, onSelect: openIntro },
            { divider: true, label: '' },
            session
              ? { label: 'Sign out', icon: <LogOut className="h-4 w-4" />, onSelect: () => void signOut() }
              : { label: 'Sign in', icon: <LogOut className="h-4 w-4" />, onSelect: () => nav('/signin') },
          ]}
        />
      </div>
      <CreateWorkspaceModal open={createWs} onClose={() => setCreateWs(false)} />
    </header>
  );
}

function CreateWorkspaceModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setName('');
      setErr(null);
    }
  }, [open]);
  const submit = () => {
    if (name.trim().length < 2) return setErr('Give the workspace a name (2+ characters).');
    onClose();
    toast({ title: 'More workspaces come with Agency', body: `Email hello@avivbraun.com and we’ll set up “${name.trim()}” for you.` });
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a workspace"
      description="Workspaces keep spars, personas and reports separate, e.g. one per product line or client."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={submit}>
            Request workspace
          </Button>
        </>
      }
    >
      <Field label="Workspace name" error={err} htmlFor="ws-name">
        <input
          id="ws-name"
          className={cx('input', err && 'input-error')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setErr(null);
          }}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="e.g. Northbeam EMEA"
        />
      </Field>
    </Modal>
  );
}

const NOTIF_ICONS: Record<string, ReactNode> = {
  share: <Share2 className="h-3.5 w-3.5" />,
  score: <TrendingUp className="h-3.5 w-3.5" />,
  objection: <MessageSquareWarning className="h-3.5 w-3.5" />,
  digest: <Mail className="h-3.5 w-3.5" />,
  member: <UserPlus className="h-3.5 w-3.5" />,
};

function NotificationBell() {
  const notifications = useApp((s) => s.notifications);
  const markRead = useApp((s) => s.markNotificationRead);
  const markAll = useApp((s) => s.markAllNotificationsRead);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const nav = useNavigate();
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        className="relative flex h-9 w-9 items-center justify-center rounded-[3px] text-sand-600 transition hover:bg-sand-200/60 hover:text-sand-900"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-ember-500 px-1 text-[10px] font-bold text-white ring-2 ring-[#f8f9fb]">
            {unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 z-50 mt-1.5 w-[360px] overflow-hidden rounded-[3px] border border-sand-200 bg-[#ffffff] shadow-lift"
          >
            <div className="flex items-center justify-between border-b border-sand-200/80 px-4 py-3">
              <p className="text-sm font-semibold">Notifications</p>
              <button
                onClick={() => {
                  markAll();
                  toast({ title: 'All caught up', tone: 'success' });
                }}
                disabled={!unread}
                className="text-xs font-medium text-ember-600 hover:text-ember-700 disabled:text-sand-400"
              >
                Mark all as read
              </button>
            </div>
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
                    <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', n.read ? 'bg-sand-100 text-sand-500' : 'bg-ember-100 text-ember-600')}>
                      {NOTIF_ICONS[n.kind]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cx('truncate text-[13px]', n.read ? 'text-sand-700' : 'font-semibold text-sand-900')}>{n.title}</span>
                        {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ember-500" />}
                      </span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-sand-500">{n.body}</span>
                      <span className="mt-1 block text-[11px] text-sand-400">{relativeTime(n.at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-sand-200/80 bg-sand-50/60 px-4 py-2.5 text-center">
              <button
                onClick={() => {
                  setOpen(false);
                  nav('/settings/notifications');
                }}
                className="text-xs font-medium text-sand-600 hover:text-sand-900"
              >
                Notification settings
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: [string, ReactNode][] = [
    ['Command palette', <><Kbd>{modKey}</Kbd><Kbd>K</Kbd></>],
    ['Search', <Kbd>/</Kbd>],
    ['New deal', <Kbd>N</Kbd>],
    ['Go to Deals', <><Kbd>G</Kbd><Kbd>D</Kbd></>],
    ['Go to Spars', <><Kbd>G</Kbd><Kbd>S</Kbd></>],
    ['Go to Personas', <><Kbd>G</Kbd><Kbd>P</Kbd></>],
    ['Go to Reports', <><Kbd>G</Kbd><Kbd>R</Kbd></>],
    ['Start spar (in a spar)', <><Kbd>{modKey}</Kbd><Kbd>↵</Kbd></>],
    ['Show shortcuts', <Kbd>?</Kbd>],
  ];
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts" width="max-w-md">
      <ul className="divide-y divide-sand-200/70 pb-2">
        {rows.map(([label, keys]) => (
          <li key={label} className="flex items-center justify-between py-2.5 text-sm text-sand-700">
            {label}
            <span className="flex gap-1">{keys}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
