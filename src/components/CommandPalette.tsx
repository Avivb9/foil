import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  CircleHelp,
  CreditCard,
  FileText,
  Keyboard,
  FileSearch,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { TEAMS } from '../logic/flags';
import { scorePositioning } from '../logic/scoring';
import { useApp } from '../store/app';
import { useDeals } from '../store/deals';
import { useUI } from '../store/ui';
import { cx, useDialogFocus } from './ui';

interface Cmd {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  keywords?: string;
  run: () => void;
}

export function CommandPalette() {
  const { paletteOpen, setPalette, openIntro, setShortcuts } = useUI();
  const spars = useApp((s) => s.spars);
  const reports = useApp((s) => s.reports);
  const pageReports = useApp((s) => s.pageReports);
  const weights = useApp((s) => s.weights);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const drafts = useDeals((s) => s.drafts);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette(!useUI.getState().paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPalette]);

  useEffect(() => {
    if (paletteOpen) {
      setQ('');
      setActive(0);
    }
  }, [paletteOpen]);

  const close = () => setPalette(false);
  useDialogFocus(boxRef, paletteOpen, close);
  const go = (path: string) => () => nav(path);

  const commands = useMemo<Cmd[]>(() => {
    const list: Cmd[] = [
      { id: 'new-test', group: 'Actions', label: 'New page test', icon: <Plus className="h-4 w-4" />, hint: 'N', keywords: 'create url website', run: go('/deals/new') },
      { id: 'new', group: 'Actions', label: 'New positioning check', icon: <Plus className="h-4 w-4" />, keywords: 'create statement', run: go('/positioning/new') },
      ...(spars.some((s) => s.id === 'kestrel')
        ? [{ id: 'strong', group: 'Actions', label: 'Example: Kestrel with a strong statement', icon: <Sparkles className="h-4 w-4" />, keywords: 'load sample', run: go('/positioning/kestrel?example=strong') }]
        : []),
      { id: 'weights', group: 'Actions', label: 'Change scoring weights', icon: <SlidersHorizontal className="h-4 w-4" />, keywords: 'settings scoring', run: go('/settings/scoring') },
      { id: 'about', group: 'Actions', label: 'Getting started', icon: <BookOpen className="h-4 w-4" />, keywords: 'intro overview', run: openIntro },
      { id: 'help', group: 'Actions', label: 'Help', icon: <CircleHelp className="h-4 w-4" />, keywords: 'support contact questions', run: go('/help') },
      { id: 'keys', group: 'Actions', label: 'Keyboard shortcuts', icon: <Keyboard className="h-4 w-4" />, run: () => setShortcuts(true) },
      { id: 'nav-deals', group: 'Go to', label: 'Page tests', icon: <FileSearch className="h-4 w-4" />, hint: 'G D', run: go('/deals') },
      { id: 'nav-berlin', group: 'Go to', label: 'Example: Berlin analytics', icon: <FileSearch className="h-4 w-4" />, run: go('/deals/berlin') },
      { id: 'nav-spars', group: 'Go to', label: 'Positioning', icon: <Target className="h-4 w-4" />, hint: 'G S', run: go('/positioning') },
      { id: 'nav-personas', group: 'Go to', label: 'Buyers', icon: <Users className="h-4 w-4" />, hint: 'G P', run: go('/buyers') },
      { id: 'nav-reports', group: 'Go to', label: 'Reports', icon: <FileText className="h-4 w-4" />, hint: 'G R', run: go('/reports') },
      { id: 'nav-settings', group: 'Go to', label: 'Settings', icon: <Settings className="h-4 w-4" />, run: go('/settings/profile') },
      ...(TEAMS ? [{ id: 'nav-team', group: 'Go to', label: 'Team', icon: <Users className="h-4 w-4" />, keywords: 'invite people members shared', run: go('/settings/team') }] : []),
      { id: 'nav-billing', group: 'Go to', label: 'Billing', icon: <CreditCard className="h-4 w-4" />, keywords: 'plan invoice', run: go('/settings/billing') },
    ];
    for (const d of drafts) {
      list.push({ id: `deal-${d.id}`, group: 'Page tests', label: d.name, icon: <FileSearch className="h-4 w-4" />, keywords: `${d.buyer} ${d.vendors.map((v) => v.name).join(' ')}`, run: go(`/deals/${d.id}`) });
    }
    for (const s of spars) {
      const src = s.lastRun ?? { company: s.company, fields: s.draft, mode: s.mode };
      const score = scorePositioning(src.company, src.fields, src.mode, weights).overall;
      list.push({ id: `spar-${s.id}`, group: 'Positioning checks', label: s.company, hint: `${score}/100`, icon: <Target className="h-4 w-4" />, keywords: `${s.product} ${s.segment} ${s.owner}`, run: go(`/positioning/${s.id}`) });
    }
    for (const r of [...pageReports, ...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8)) {
      list.push({ id: `rep-${r.id}`, group: 'Reports', label: r.title, icon: <FileText className="h-4 w-4" />, keywords: r.createdBy, run: go(`/reports/${r.id}`) });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spars, reports, pageReports, weights, drafts]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return commands;
    return commands.filter((c) => `${c.label} ${c.group} ${c.keywords ?? ''}`.toLowerCase().includes(t));
  }, [q, commands]);

  useEffect(() => setActive(0), [q]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const exec = (c: Cmd | undefined) => {
    if (!c) return;
    close();
    c.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      exec(filtered[active]);
    }
  };

  let lastGroup = '';

  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div className="no-print fixed inset-0 z-[80] flex items-start justify-center p-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="fixed inset-0 bg-sand-950/40 backdrop-blur-[2px]" onClick={close} />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="relative w-full max-w-xl overflow-hidden rounded-[5px] border border-sand-200 bg-[#ffffff] shadow-lift"
            ref={boxRef}
            role="dialog"
            aria-modal="true"
            aria-label="Search"
          >
            <div className="flex items-center gap-3 border-b border-sand-200 px-4">
              <Search className="h-4 w-4 text-sand-600" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search page tests, checks and reports"
                className="h-12 flex-1 bg-transparent text-[15px] text-sand-900 placeholder:text-sand-400 focus:outline-none"
                aria-label="Search"
              />
              <button onClick={close} className="kbd" aria-label="Close search">
                Esc
              </button>
            </div>
            <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-1.5">
              {filtered.length === 0 && (
                <div className="px-4 py-10 text-center text-sm text-sand-500">
                  Nothing matches “{q}”. Try a company name or a page, like “Settings”.
                </div>
              )}
              {filtered.map((c, i) => {
                const header = c.group !== lastGroup ? c.group : null;
                lastGroup = c.group;
                return (
                  <div key={c.id}>
                    {header && <div className="px-3 pb-1 pt-2.5 text-[12px] font-semibold text-sand-600">{header}</div>}
                    <button
                      data-idx={i}
                      onMouseMove={() => setActive(i)}
                      onClick={() => exec(c)}
                      className={cx('flex w-full items-center gap-3 rounded-[3px] px-3 py-2.5 text-left text-sm', i === active ? 'bg-ember-50 text-sand-900' : 'text-sand-700')}
                    >
                      <span className={cx(i === active ? 'text-ember-600' : 'text-sand-600')}>{c.icon}</span>
                      <span className="flex-1 truncate">{c.label}</span>
                      {c.hint && <span className="text-xs tabular-nums text-sand-600">{c.hint}</span>}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 border-t border-sand-200 bg-sand-50/70 px-4 py-2 text-[12px] text-sand-500">
              <span className="flex items-center gap-1">
                <kbd className="kbd">↑</kbd>
                <kbd className="kbd">↓</kbd> move
              </span>
              <span className="flex items-center gap-1">
                <kbd className="kbd">↵</kbd> open
              </span>
              <span className="ml-auto">{filtered.length} results</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
