import { motion } from 'framer-motion';
import { ArrowDownUp, CopyPlus, FileText, Filter, MoreHorizontal, Plus, Search, Target, Trash2, TrendingUp, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ScorePill } from '../components/spar/bits';
import { Sparkline } from '../components/spar/charts';
import { Avatar, Badge, Button, EmptyState, IconButton, Menu, Modal, cx } from '../components/ui';
import { formatDateTime, relativeTime } from '../logic/format';
import { generateObjections } from '../logic/objections';
import { scoreSnapshot } from '../logic/scoring';
import type { SparStatus } from '../logic/types';
import { useApp } from '../store/app';
import { toast } from '../store/ui';
import { STATUS_TONE } from './SparWorkspace';

type SortKey = 'recent' | 'score-desc' | 'score-asc' | 'name';
const SORTS: Record<SortKey, string> = { recent: 'Last run', 'score-desc': 'Highest score', 'score-asc': 'Lowest score', name: 'Company name' };
const STATUSES: (SparStatus | 'All')[] = ['All', 'Draft', 'Needs work', 'In review', 'Launch-ready'];

export default function SparsList() {
  const spars = useApp((s) => s.spars);
  const weights = useApp((s) => s.weights);
  const personas = useApp((s) => s.personas);
  const duplicateSpar = useApp((s) => s.duplicateSpar);
  const deleteSpar = useApp((s) => s.deleteSpar);
  const createReport = useApp((s) => s.createReport);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState<SparStatus | 'All'>('All');
  const [owner, setOwner] = useState<string>('Anyone');
  const [sort, setSort] = useState<SortKey>('recent');
  const [toDelete, setToDelete] = useState<string | null>(null);

  useEffect(() => {
    if (q) params.set('q', q);
    else params.delete('q');
    setParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const rows = useMemo(
    () =>
      spars.map((s) => {
        const src = s.lastRun ?? { company: s.company, fields: s.draft, mode: s.mode, personaIds: [] };
        const score = scoreSnapshot(src, weights).overall;
        const trend = s.versions.map((v) => scoreSnapshot(v, weights).overall);
        const panel = personas.filter((p) => p.enabled);
        const deal = s.lastRun ? generateObjections(s.lastRun.company, s.lastRun.fields, s.lastRun.mode, panel, weights).filter((o) => o.severity === 'dealbreaker').length : 0;
        return { s, score, trend, deal };
      }),
    [spars, weights, personas],
  );

  const owners = useMemo(() => ['Anyone', ...Array.from(new Set(spars.map((s) => s.owner)))], [spars]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = rows.filter(
      ({ s }) =>
        (status === 'All' || s.status === status) &&
        (owner === 'Anyone' || s.owner === owner) &&
        (!t || `${s.company} ${s.product} ${s.segment} ${s.owner}`.toLowerCase().includes(t)),
    );
    const at = (x: (typeof rows)[number]) => new Date(x.s.lastRun?.at ?? x.s.updatedAt).getTime();
    return list.sort((a, b) =>
      sort === 'recent' ? at(b) - at(a) : sort === 'score-desc' ? b.score - a.score : sort === 'score-asc' ? a.score - b.score : a.s.company.localeCompare(b.s.company),
    );
  }, [rows, q, status, owner, sort]);

  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length) : 0;
  const ready = rows.filter((r) => r.s.status === 'Launch-ready').length;
  const openDeal = rows.reduce((a, r) => a + r.deal, 0);
  const lifts = rows.filter((r) => r.trend.length > 1).map((r) => r.trend[r.trend.length - 1] - r.trend[0]);
  const avgLift = lifts.length ? Math.round(lifts.reduce((a, b) => a + b, 0) / lifts.length) : 0;
  const filtersOn = status !== 'All' || owner !== 'Anyone' || q;

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-extrabold leading-tight text-ember-900">Positioning</h1>
          <p className="mt-1 text-sm text-sand-600">Check a positioning statement before you publish it. The quick check follows written rules, so the same words always get the same score. Then the five AI buyers from your page tests say where they would stop reading.</p>
        </div>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => nav('/positioning/new')}>
          New check
        </Button>
      </div>

      {spars.length > 0 && <>
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Average score" value={avg} suffix="/100" />
        <Stat label="Average gain across versions" value={avgLift} prefix={avgLift > 0 ? '+' : ''} suffix=" pts" accent />
        <Stat label="Launch-ready" value={ready} suffix={` of ${rows.length}`} />
        <Stat label="Open deal-breakers" value={openDeal} />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-600" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or product" className="input pl-9" aria-label="Search positioning checks" />
          {q && (
            <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sand-600 hover:text-sand-700">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1 rounded-[3px] border border-sand-200 bg-sand-100/80 p-0.5">
          {STATUSES.map((st) => (
            <button
              key={st}
              onClick={() => setStatus(st)}
              aria-pressed={status === st}
              className={cx('rounded-md px-2.5 py-1.5 text-[13px] font-medium transition', status === st ? 'bg-white text-sand-900 shadow-card ring-1 ring-sand-200' : 'text-sand-500 hover:text-sand-800')}
            >
              {st}
            </button>
          ))}
        </div>
        {owners.length > 2 && <Menu
          trigger={({ toggle }) => (
            <Button size="md" onClick={toggle} icon={<Filter className="h-3.5 w-3.5" />}>
              {owner === 'Anyone' ? 'Owner' : owner}
            </Button>
          )}
          items={owners.map((o) => ({ label: o, checked: o === owner, onSelect: () => setOwner(o) }))}
          width="w-52"
        />}
        <Menu
          align="right"
          trigger={({ toggle }) => (
            <Button size="md" onClick={toggle} icon={<ArrowDownUp className="h-3.5 w-3.5" />}>
              {SORTS[sort]}
            </Button>
          )}
          items={(Object.keys(SORTS) as SortKey[]).map((k) => ({ label: SORTS[k], checked: k === sort, onSelect: () => setSort(k) }))}
          width="w-48"
        />
        {filtersOn && (
          <button
            onClick={() => {
              setQ('');
              setStatus('All');
              setOwner('Anyone');
            }}
            className="text-[13px] font-medium text-ember-600 hover:text-ember-700"
          >
            Clear filters
          </button>
        )}
      </div>

      </>}

      <div className="card mt-4 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm sm:min-w-[820px]">
            <thead>
              <tr className="border-b border-sand-200/80 bg-sand-50/70 text-[13px] font-semibold text-sand-600">
                <th className="px-5 py-3">Company</th>
                <th className="px-3 py-3">Score</th>
                <th className="hidden px-3 py-3 sm:table-cell">Trend</th>
                <th className="hidden px-3 py-3 sm:table-cell">Status</th>
                <th className="hidden px-3 py-3 sm:table-cell">Last run</th>
                <th className="hidden px-3 py-3 sm:table-cell">Owner</th>
                <th className="w-12 px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ s, score, trend, deal }, i) => (
                  <motion.tr
                    key={s.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.035 }}
                    className="group relative border-b border-sand-100 transition last:border-0 hover:bg-ember-50/40"
                  >
                    <td className="w-full max-w-0 px-4 py-3.5 sm:w-auto sm:max-w-none sm:px-5">
                      <div className="flex items-center gap-3">
                        <span className="display flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-sand-200 bg-sand-50 text-[15px] font-semibold text-sand-700">{s.company.charAt(0)}</span>
                        <div className="min-w-0">
                          <Link to={`/positioning/${s.id}`} className="block truncate font-semibold text-sand-900 after:absolute after:inset-0 group-hover:text-ember-700">
                            {s.company}
                          </Link>
                          <p className="truncate text-xs text-sand-500">
                            <span className="sm:hidden">{s.status}</span>
                            <span className="hidden sm:inline">{[s.product, s.segment].filter(Boolean).join(' · ')}</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-2">
                        <ScorePill score={score} />
                        {deal > 0 && (
                          <span title={`${deal} open deal-breakers`} className="rounded-full bg-red-50 px-1.5 text-[12px] font-semibold text-red-700 ring-1 ring-inset ring-red-200">
                            {deal}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="hidden px-3 py-3.5 sm:table-cell">{trend.length > 1 ? <Sparkline values={trend} width={84} height={28} /> : <span className="text-xs text-sand-600">1 version</span>}</td>
                    <td className="hidden px-3 py-3.5 sm:table-cell">
                      <Badge tone={STATUS_TONE[s.status]} dot>
                        {s.status}
                      </Badge>
                    </td>
                    <td className="hidden px-3 py-3.5 text-[13px] text-sand-600 sm:table-cell" title={s.lastRun ? formatDateTime(s.lastRun.at) : ''}>
                      {s.lastRun ? relativeTime(s.lastRun.at) : <span className="text-sand-600">Not run</span>}
                    </td>
                    <td className="hidden px-3 py-3.5 sm:table-cell">
                      <span className="flex items-center gap-2 text-[13px] text-sand-700">
                        <Avatar name={s.owner} size={22} />
                        {s.owner}
                      </span>
                    </td>
                    <td className="relative z-10 px-3 py-3.5">
                      <Menu
                        align="right"
                        width="w-48"
                        trigger={({ toggle }) => (
                          <IconButton label={`Actions for ${s.company}`} onClick={toggle} className="h-8 w-8 opacity-60 group-hover:opacity-100">
                            <MoreHorizontal className="h-4 w-4" />
                          </IconButton>
                        )}
                        items={[
                          { label: 'Open', icon: <Target className="h-4 w-4" />, onSelect: () => nav(`/positioning/${s.id}`) },
                          {
                            label: 'Create report',
                            icon: <FileText className="h-4 w-4" />,
                            onSelect: () => {
                              if (!s.lastRun) return toast({ tone: 'error', title: 'Run this check first' });
                              const r = createReport(s.id, s.lastRun);
                              toast({ tone: 'success', title: 'Report created', action: { label: 'Open', onClick: () => nav(`/reports/${r.id}`) } });
                            },
                          },
                          {
                            label: 'Duplicate',
                            icon: <CopyPlus className="h-4 w-4" />,
                            onSelect: () => {
                              duplicateSpar(s.id);
                              toast({ tone: 'success', title: `${s.company} duplicated` });
                            },
                          },
                          { divider: true, label: '' },
                          { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, danger: true, onSelect: () => setToDelete(s.id) },
                        ]}
                      />
                    </td>
                  </motion.tr>
                ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title={rows.length ? 'No checks match these filters' : 'No positioning checks yet'}
            body={rows.length ? 'Try a different search or clear the filters.' : 'Write your statement in five parts. Foil scores it and shows which part to fix, then your five AI buyers react to it.'}
            action={
              rows.length ? (
                <Button
                  onClick={() => {
                    setQ('');
                    setStatus('All');
                    setOwner('Anyone');
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button variant="primary" onClick={() => nav('/positioning/new')}>
                  Start a check
                </Button>
              )
            }
          />
        )}
      </div>
      {rows.length > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-sand-500">
          <TrendingUp className="h-3.5 w-3.5" /> Scores use your own weights. Change them in Settings and every score updates.
        </p>
      )}

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title={`Delete ${spars.find((s) => s.id === toDelete)?.company ?? 'check'}?`}
        description="This removes the check, its versions and its reports. It cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-autofocus
              onClick={() => {
                const name = spars.find((s) => s.id === toDelete)?.company;
                if (toDelete) deleteSpar(toDelete);
                setToDelete(null);
                toast({ title: `${name} deleted` });
              }}
            >
              Delete check
            </Button>
          </>
        }
      />
    </div>
  );
}

function Stat({ label, value, prefix = '', suffix = '', accent }: { label: string; value: number; prefix?: string; suffix?: string; accent?: boolean }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="text-[12px] font-medium text-sand-500">{label}</p>
      <p className={cx('mt-1 font-display text-[30px] font-bold leading-none tabular-nums', accent ? 'text-emerald-700' : 'text-sand-900')}>
        {prefix}
        {value}
        <span className="font-sans text-sm font-medium text-sand-500">{suffix}</span>
      </p>
    </div>
  );
}
