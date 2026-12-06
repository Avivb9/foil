import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleDashed,
  ClipboardCopy,
  Code2 as Github,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Quote,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Logo } from '../components/Logo';
import {
  ROLE_LABEL,
  ROLE_ORDER,
  TEMPLATES,
  type LiveBrief,
  type LiveRequirement,
  type LiveTemplate,
  type LiveVendorInput,
  type RoleKey,
} from '../data/liveTemplates';

// ─── Types mirrored from the API ───────────────────────────────────────────
type Verdict = 'met' | 'not_met' | 'unclear';
interface CheckedReq {
  id: string;
  status: Verdict;
  effective: Verdict;
  quote: string | null;
  url: string | null;
  note?: string;
  citation: { status: string; url: string | null };
}
interface AgentRun {
  role: RoleKey;
  model: string;
  vendors: { vendor: string; fitScore: number; topConcern?: string; requirements: CheckedReq[] }[];
  preferred: string;
  reason: string;
  citationStats: { checked: number; verified: number; downgraded: number };
  trace: { inputTokens: number | null; outputTokens: number | null; latencyMs: number; modelVersion: string | null };
}
interface Outcome {
  result: 'win' | 'no_decision';
  vendor?: string;
  why: 'majority' | 'no_eligible_vendor' | 'no_majority' | 'economic_buyer_veto';
  blockers: { vendor: string; requirement: string; owner: RoleKey; effective: Verdict }[];
  votes: Record<RoleKey, string>;
  contradictions: RoleKey[];
}
interface Phase {
  snapshotId: string;
  agents?: AgentRun[];
  outcome?: Outcome;
  at?: string;
}
interface FixDraft {
  requirement: string;
  vendor: string;
  url: string;
  heading: string;
  paragraph: string;
  toConfirm: string[];
  grounding: { quote: string; status: string }[];
  why: string;
}
interface Session {
  id: string;
  createdAt: string;
  mode: 'live' | 'replay';
  template: string;
  brief: LiveBrief;
  vendors: (LiveVendorInput & { yours?: boolean })[];
  pages: { vendor: string; url: string; status: number; chars: number; truncated: boolean; error?: string }[];
  baseline: Phase;
  fixes?: FixDraft[];
  approved?: { vendor: string; url: string; requirement: string; heading: string; paragraph: string; edited: boolean }[];
  after?: Phase;
  access: { mode: string; label?: string };
}
interface Metrics {
  usage: Record<string, number>;
  quality: { quotesChecked: number; quotesVerified: number | null; metDowngraded: number; draftsEditedByPMM: number | null };
  impact: { hoursGivenBack: number; assumption: string };
  reliability: { failures: number; avgLatencyMs: number | null };
  guardrails: { live: boolean; dailyCap: number | null; usedToday: number };
}

const SITE = 'https://avivbraun.com/?utm_source=foil&utm_medium=app&utm_campaign=portfolio&utm_content=live_footer';
const REPO = 'https://github.com/Avivb9/foil';
const CODE_KEY = 'foil.accessCode';
const FEATURED = 'BRpW_ah2'; // first live run on the monday.com template, with an approved fix and re-run

async function api<T>(body: Record<string, unknown>): Promise<T> {
  const res = await fetch('/api/live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok) throw Object.assign(new Error(j.error ?? `HTTP ${res.status}`), { data: j });
  return j as T;
}
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
const pct = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k) ?? '';
    } catch {
      return '';
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

function verdictLabel(v: Verdict, kind: LiveRequirement['kind']) {
  if (kind === 'deal_breaker') return v === 'met' ? 'Safe' : v === 'not_met' ? 'Triggered' : 'Unclear';
  return v === 'met' ? 'Met' : v === 'not_met' ? 'Not met' : 'Unclear';
}
const verdictTone = (v: Verdict) =>
  v === 'met' ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : v === 'not_met' ? 'bg-rose-50 text-rose-800 ring-rose-200' : 'bg-amber-50 text-amber-800 ring-amber-200';

function whyText(o: Outcome, yours: string) {
  if (o.result === 'win') return `${o.vendor} has a majority of the committee and no owner blocks it.`;
  if (o.why === 'no_eligible_vendor') return `Every vendor is blocked by at least one requirement owner, so the committee stays with the status quo.`;
  if (o.why === 'economic_buyer_veto') return `The economic buyer vetoed the leading vendor.`;
  return `No vendor got more votes than "no decision"${o.blockers.some((b) => b.vendor === yours) ? `, and ${yours} is blocked` : ''}.`;
}

// ─── Page ──────────────────────────────────────────────────────────────────
type Step = 'idle' | 'freezing' | 'committee' | 'deciding' | 'done';
type Member = { state: 'waiting' | 'running' | 'done' | 'error'; run?: AgentRun; error?: string; ms?: number };

export default function Live() {
  const [tpl, setTpl] = useState<LiveTemplate>(TEMPLATES[0]);
  const [brief, setBrief] = useState<LiveBrief>(TEMPLATES[0].brief);
  const [vendors, setVendors] = useState<LiveVendorInput[]>(TEMPLATES[0].vendors);
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState(storage.get(CODE_KEY));
  const [session, setSession] = useState<Session | null>(null);
  const [step, setStep] = useState<Step>('idle');
  const [phase, setPhase] = useState<'baseline' | 'after'>('baseline');
  const [members, setMembers] = useState<Record<string, Member>>({});
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // open a shared or replayed run from ?s=
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('s');
    if (id) void openSession(id);
    void loadMetrics();
  }, []);

  async function loadMetrics() {
    try {
      const r = await fetch('/api/live?op=metrics');
      if (r.ok) setMetrics(await r.json());
    } catch {
      /* metrics are optional */
    }
  }

  async function openSession(id: string) {
    setError(null);
    setStep('deciding');
    try {
      const r = await fetch(`/api/live?op=session&id=${encodeURIComponent(id)}`);
      if (!r.ok) throw new Error('That run was not found.');
      const s: Session = await r.json();
      const t = TEMPLATES.find((x) => x.key === s.template) ?? TEMPLATES[2];
      setTpl(t);
      setBrief(s.brief);
      setVendors(s.vendors.map(({ name, urls, text }) => ({ name, urls, text })));
      setSession(s);
      setPhase(s.after?.outcome ? 'after' : 'baseline');
      setStep('done');
      history.replaceState(null, '', `/live?s=${s.id}`);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    } catch (e) {
      setError((e as Error).message);
      setStep('idle');
    }
  }

  function pick(t: LiveTemplate) {
    if (t.mode === 'replay' && t.replayId) return void openSession(t.replayId);
    setTpl(t);
    setBrief(structuredClone(t.brief));
    setVendors(structuredClone(t.vendors));
    setSession(null);
    setStep('idle');
    setError(null);
    setEditing(t.key === 'custom');
    history.replaceState(null, '', '/live');
  }

  async function runCommittee(s: Session, which: 'baseline' | 'after', keep: Record<string, Member> = {}) {
    setPhase(which);
    setStep('committee');
    setMembers(Object.fromEntries(ROLE_ORDER.map((r) => [r, keep[r]?.state === 'done' ? keep[r] : ({ state: 'running' } as Member)])));
    const results = await Promise.all(
      ROLE_ORDER.map(async (role, k) => {
        if (keep[role]?.state === 'done' && keep[role].run) return keep[role].run!; // retry only who failed
        await sleep(k * 900); // stagger so five calls don't land in the same instant
        const t0 = performance.now();
        try {
          const run = await api<AgentRun>({ op: 'agent', sessionId: s.id, role, phase: which });
          setMembers((m) => ({ ...m, [role]: { state: 'done', run, ms: performance.now() - t0 } }));
          return run;
        } catch (e) {
          setMembers((m) => ({ ...m, [role]: { state: 'error', error: (e as Error).message } }));
          return null;
        }
      }),
    );
    if (results.some((r) => !r)) {
      setError('A committee member could not finish (free-tier model hiccup). Retry re-runs only that member; the pages stay frozen.');
      setStep('done');
      return;
    }
    setStep('deciding');
    const { session: next } = await api<{ outcome: Outcome; session: Session }>({ op: 'decide', sessionId: s.id, phase: which, agents: results });
    setSession(next);
    setStep('done');
    void loadMetrics();
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  }

  async function start() {
    setError(null);
    setSession(null);
    setStep('freezing');
    storage.set(CODE_KEY, code.trim());
    try {
      const { session: s } = await api<{ session: Session }>({
        op: 'freeze',
        template: tpl.key,
        code: code.trim() || undefined,
        brief,
        vendors: vendors.map((v) => ({ ...v, urls: v.urls.filter(Boolean) })),
      });
      setSession(s);
      history.replaceState(null, '', `/live?s=${s.id}`);
      await runCommittee(s, 'baseline');
    } catch (e) {
      setError((e as Error).message);
      setStep('idle');
    }
  }

  async function retry() {
    if (!session) return;
    setError(null);
    await runCommittee(session, session.after && !session.after.outcome ? 'after' : 'baseline', members);
  }

  const busy = step === 'freezing' || step === 'committee' || step === 'deciding';
  const liveLeft = metrics?.guardrails.dailyCap != null ? Math.max(0, metrics.guardrails.dailyCap - metrics.guardrails.usedToday) : null;

  return (
    <div className="min-h-screen bg-[#f8f9fb] text-sand-800">
      <TopNav />
      <div className="mx-auto max-w-6xl px-5 sm:px-6">
        <header className="pb-10 pt-12">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live models
            </span>
            <span className="rounded-full bg-white px-2.5 py-1 text-xs text-sand-600 ring-1 ring-sand-200">Every quote checked by code</span>
            <span className="rounded-full bg-white px-2.5 py-1 text-xs text-sand-600 ring-1 ring-sand-200">$0 per run</span>
          </div>
          <h1 className="mt-5 max-w-4xl font-display text-4xl font-semibold leading-[1.08] tracking-tight text-sand-900 sm:text-5xl">
            Put your positioning in front of a buying committee. Find the sentence that loses the deal.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-sand-600">
            Five AI buyers read your pages and your competitors’ pages, judge every requirement they own and quote the page. Code checks each quote and decides the deal. Then you approve a fix and re-run to see if the committee moves.
          </p>
        </header>

        {/* 1. Starting point */}
        <StepTitle n={1} title="Pick a starting point" />
        <div className="grid gap-3 md:grid-cols-3">
          {TEMPLATES.map((t) => (
            <button
              key={t.key}
              onClick={() => pick(t)}
              disabled={busy}
              className={cx(
                'group rounded-xl border bg-white p-4 text-left shadow-card transition hover:border-sand-300 hover:shadow-lift disabled:opacity-60',
                tpl.key === t.key ? 'border-ember-400 ring-2 ring-ember-100' : 'border-sand-200',
              )}
            >
              <div className="flex items-center justify-between">
                <span className={cx('rounded-md px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider', t.mode === 'live' ? 'bg-ember-50 text-ember-700' : 'bg-sand-100 text-sand-600')}>
                  {t.mode === 'live' ? 'Live' : 'Replay · instant'}
                </span>
                {tpl.key === t.key && <CheckCircle2 className="h-4 w-4 text-ember-500" />}
              </div>
              <div className="mt-3 font-medium text-sand-900">{t.label}</div>
              <p className="mt-1 text-sm leading-relaxed text-sand-500">{t.blurb}</p>
            </button>
          ))}
        </div>

        <button
          onClick={() => openSession(FEATURED)}
          disabled={busy}
          className="mt-3 flex w-full items-center justify-between gap-3 rounded-xl border border-dashed border-sand-300 bg-white/60 px-4 py-3 text-left text-sm text-sand-600 transition hover:border-sand-400 hover:bg-white"
        >
          <span>
            <span className="font-medium text-sand-900">See a finished live run:</span> monday.com goes from “no decision” to 5 of 5 votes after one PMM-approved pricing paragraph.
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" />
        </button>

        {/* 2. The deal */}
        {tpl.mode === 'live' && (
          <>
            <StepTitle n={2} title="The deal" />
            <div className="rounded-xl border border-sand-200 bg-white shadow-card">
              <DealSummary brief={brief} vendors={vendors} onEdit={() => setEditing((e) => !e)} editing={editing} />
              {editing && <DealEditor brief={brief} setBrief={setBrief} vendors={vendors} setVendors={setVendors} />}
            </div>

            <StepTitle n={3} title="Run the committee" />
            <div className="flex flex-col gap-4 rounded-xl border border-sand-200 bg-white p-4 shadow-card sm:flex-row sm:items-center">
              <label className="flex flex-1 items-center gap-2 rounded-lg border border-sand-200 px-3 focus-within:border-ember-400 focus-within:ring-2 focus-within:ring-ember-100">
                <KeyRound className="h-4 w-4 text-sand-400" />
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Access code (optional)"
                  className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-sand-400"
                  aria-label="Access code"
                />
              </label>
              <div className="text-xs text-sand-500 sm:w-56">
                {metrics && !metrics.guardrails.live
                  ? 'Live runs are paused. The replay still works.'
                  : code.trim()
                    ? 'Your code unlocks extra runs.'
                    : liveLeft != null
                      ? `${liveLeft} free live runs left today · 2 per visitor`
                      : 'Free live runs are capped per day.'}
              </div>
              <button
                onClick={start}
                disabled={busy}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-ember-500 px-5 font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] transition hover:bg-ember-600 disabled:bg-ember-300"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {busy ? 'Running…' : 'Run the committee'}
              </button>
            </div>
          </>
        )}

        {error && (
          <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1">{error}</div>
            {session?.mode === 'live' && (
              <button onClick={retry} className="inline-flex items-center gap-1 font-medium underline underline-offset-2">
                <RotateCcw className="h-3.5 w-3.5" /> Retry
              </button>
            )}
          </div>
        )}

        {(step === 'freezing' || step === 'committee' || (step === 'deciding' && !session?.baseline.outcome)) && (
          <Progress step={step} phase={phase} members={members} session={session} />
        )}

        <div ref={resultRef} className="scroll-mt-20">
          {session?.baseline.outcome && (
            <Results
              session={session}
              phase={phase}
              setPhase={setPhase}
              busy={busy}
              onSession={setSession}
              onRerun={(s) => runCommittee(s, 'after')}
              setError={setError}
            />
          )}
        </div>

        <Trust metrics={metrics} />
      </div>
      <footer className="mt-16 border-t border-sand-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-sand-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Built by <a className="font-medium text-sand-800 hover:underline" href={SITE}>Aviv Braun</a>, product marketer.
          </span>
          <span>A rehearsal, not ground truth: real buyers also read reviews, ask peers and talk to sales.</span>
        </div>
      </footer>
    </div>
  );
}

// ─── Pieces ────────────────────────────────────────────────────────────────
function TopNav() {
  return (
    <nav className="sticky top-0 z-30 border-b border-sand-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-6">
        <a href="/live" aria-label="Foil live">
          <Logo />
        </a>
        <div className="flex items-center gap-1 text-sm">
          <a href="/live" className="rounded-md bg-sand-100 px-3 py-1.5 font-medium text-sand-900">Live</a>
          <a href="/lab" className="rounded-md px-3 py-1.5 text-sand-600 hover:bg-sand-100 hover:text-sand-900">Lab results</a>
          <a href={REPO} className="hidden items-center gap-1.5 rounded-md px-3 py-1.5 text-sand-600 hover:bg-sand-100 hover:text-sand-900 sm:inline-flex">
            <Github className="h-3.5 w-3.5" /> GitHub
          </a>
          <a href="/" className="ml-1 hidden items-center gap-1.5 rounded-lg border border-sand-200 px-3 py-1.5 text-sand-700 hover:bg-sand-50 md:inline-flex">
            Workspace <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </nav>
  );
}

function StepTitle({ n, title, right }: { n?: number; title: string; right?: ReactNode }) {
  return (
    <div className="mb-3 mt-10 flex items-center justify-between">
      <h2 className="flex items-center gap-2.5 text-sm font-semibold uppercase tracking-wider text-sand-500">
        {n != null && <span className="grid h-6 w-6 place-items-center rounded-full bg-sand-900 font-mono text-xs text-white">{n}</span>}
        {title}
      </h2>
      {right}
    </div>
  );
}

function DealSummary({ brief, vendors, onEdit, editing }: { brief: LiveBrief; vendors: LiveVendorInput[]; onEdit: () => void; editing: boolean }) {
  return (
    <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start">
      <div className="flex-1 space-y-3">
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-sand-400">Buyer</div>
          <div className="mt-0.5 text-sand-800">{brief.buyer || <span className="text-sand-400">Describe the buyer</span>}</div>
        </div>
        <div>
          <div className="text-xs font-medium uppercase tracking-wider text-sand-400">Need</div>
          <div className="mt-0.5 text-sand-800">{brief.need || <span className="text-sand-400">What are they trying to get done?</span>}</div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {vendors.map((v, i) => (
            <span key={i} className={cx('rounded-md px-2 py-1 text-xs font-medium ring-1', i === 0 ? 'bg-ember-50 text-ember-800 ring-ember-200' : 'bg-sand-50 text-sand-700 ring-sand-200')}>
              {v.name || (i === 0 ? 'Your product' : `Competitor ${i}`)}
              {i === 0 && ' · yours'}
            </span>
          ))}
        </div>
      </div>
      <div className="flex-1">
        <div className="text-xs font-medium uppercase tracking-wider text-sand-400">Requirements (each has an owner)</div>
        <ul className="mt-1.5 space-y-1.5">
          {brief.requirements.map((r) => (
            <li key={r.id} className="flex items-start gap-2 text-sm">
              <span className={cx('mt-0.5 rounded px-1.5 font-mono text-[11px]', r.kind === 'deal_breaker' ? 'bg-rose-50 text-rose-700' : 'bg-sand-100 text-sand-600')}>{r.id}</span>
              <span className="flex-1 text-sand-800">{r.text || <span className="text-sand-400">Describe the requirement</span>}</span>
              <span className="shrink-0 text-xs text-sand-400">{ROLE_LABEL[r.owner]}</span>
            </li>
          ))}
        </ul>
      </div>
      <button onClick={onEdit} className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-sand-200 px-3 text-sm text-sand-700 hover:bg-sand-50">
        {editing ? 'Done' : 'Edit the deal'} <ChevronDown className={cx('h-4 w-4 transition', editing && 'rotate-180')} />
      </button>
    </div>
  );
}

const input = 'h-9 w-full rounded-lg border border-sand-200 bg-white px-3 text-sm outline-none placeholder:text-sand-400 focus:border-ember-400 focus:ring-2 focus:ring-ember-100';

function DealEditor({
  brief,
  setBrief,
  vendors,
  setVendors,
}: {
  brief: LiveBrief;
  setBrief: (b: LiveBrief) => void;
  vendors: LiveVendorInput[];
  setVendors: (v: LiveVendorInput[]) => void;
}) {
  const setReq = (i: number, patch: Partial<LiveRequirement>) =>
    setBrief({ ...brief, requirements: brief.requirements.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const setVendor = (i: number, patch: Partial<LiveVendorInput>) => setVendors(vendors.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  return (
    <div className="grid gap-6 border-t border-sand-200 p-5 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="text-sm font-medium text-sand-900">Vendors <span className="font-normal text-sand-400">(first one is yours)</span></div>
        {vendors.map((v, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-sand-200 p-3">
            <div className="flex gap-2">
              <input className={input} value={v.name} placeholder={i === 0 ? 'Your product' : 'Competitor'} onChange={(e) => setVendor(i, { name: e.target.value })} />
              {i > 1 && (
                <button onClick={() => setVendors(vendors.filter((_, k) => k !== i))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sand-400 hover:bg-sand-100" aria-label="Remove vendor">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            {[0, 1].map((u) => (
              <input
                key={u}
                className={input}
                value={v.urls[u] ?? ''}
                placeholder={u === 0 ? 'https://… (homepage or product page)' : 'https://… (pricing page, optional)'}
                onChange={(e) => {
                  const urls = [...v.urls];
                  urls[u] = e.target.value;
                  setVendor(i, { urls });
                }}
              />
            ))}
            <details className="text-sm">
              <summary className="cursor-pointer text-sand-500 hover:text-sand-800">Paste copy instead (e.g. an unpublished draft)</summary>
              <textarea
                className="mt-2 h-28 w-full rounded-lg border border-sand-200 p-3 text-sm outline-none focus:border-ember-400 focus:ring-2 focus:ring-ember-100"
                value={v.text ?? ''}
                placeholder="Paste page copy. Foil tests exactly this text."
                onChange={(e) => setVendor(i, { text: e.target.value })}
              />
            </details>
          </div>
        ))}
        {vendors.length < 4 && (
          <button onClick={() => setVendors([...vendors, { name: '', urls: [''] }])} className="inline-flex items-center gap-1.5 text-sm font-medium text-ember-600 hover:text-ember-700">
            <Plus className="h-4 w-4" /> Add a competitor
          </button>
        )}
      </div>
      <div className="space-y-4">
        <div className="text-sm font-medium text-sand-900">Buyer and requirements</div>
        <input className={input} value={brief.buyer} placeholder="Buyer: who is buying, size, region" onChange={(e) => setBrief({ ...brief, buyer: e.target.value })} />
        <input className={input} value={brief.need} placeholder="Need: the job they're hiring a product for" onChange={(e) => setBrief({ ...brief, need: e.target.value })} />
        <input className={input} value={brief.budget} placeholder="Budget and how finance thinks about cost" onChange={(e) => setBrief({ ...brief, budget: e.target.value })} />
        <input className={input} value={brief.statusQuo} placeholder="Status quo if they buy nothing" onChange={(e) => setBrief({ ...brief, statusQuo: e.target.value })} />
        {brief.requirements.map((r, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-sand-200 p-3">
            <div className="flex gap-2">
              <input className={input} value={r.text} placeholder="Requirement" onChange={(e) => setReq(i, { text: e.target.value })} />
              {brief.requirements.length > 1 && (
                <button
                  onClick={() => setBrief({ ...brief, requirements: brief.requirements.filter((_, k) => k !== i) })}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sand-400 hover:bg-sand-100"
                  aria-label="Remove requirement"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <select className={input} value={r.kind} onChange={(e) => setReq(i, { kind: e.target.value as LiveRequirement['kind'] })}>
                <option value="must_have">Must-have</option>
                <option value="deal_breaker">Deal-breaker</option>
              </select>
              <select className={input} value={r.owner} onChange={(e) => setReq(i, { owner: e.target.value as RoleKey })}>
                {ROLE_ORDER.map((k) => (
                  <option key={k} value={k}>
                    Owner: {ROLE_LABEL[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
        {brief.requirements.length < 5 && (
          <button
            onClick={() =>
              setBrief({
                ...brief,
                requirements: [...brief.requirements, { id: `R${brief.requirements.length + 1}`, kind: 'must_have', text: '', owner: 'economic_buyer', terms: [] }],
              })
            }
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ember-600 hover:text-ember-700"
          >
            <Plus className="h-4 w-4" /> Add a requirement
          </button>
        )}
      </div>
    </div>
  );
}

function Progress({ step, phase, members, session }: { step: Step; phase: 'baseline' | 'after'; members: Record<string, Member>; session: Session | null }) {
  return (
    <div className="mt-6 rounded-xl border border-sand-200 bg-white p-5 shadow-card">
      <div className="flex items-center gap-2 text-sm font-medium text-sand-900">
        <Loader2 className="h-4 w-4 animate-spin text-ember-500" />
        {step === 'freezing' ? 'Reading and freezing every page…' : step === 'deciding' ? 'Code is deciding the deal…' : phase === 'after' ? 'Re-running the committee on your edited page…' : 'The committee is reading…'}
      </div>
      {session && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {session.pages.map((p) => (
            <span key={p.url} className={cx('rounded-md px-2 py-1 font-mono text-[11px] ring-1', p.chars > 300 ? 'bg-sand-50 text-sand-600 ring-sand-200' : 'bg-rose-50 text-rose-700 ring-rose-200')}>
              {p.url.replace(/^https?:\/\//, '').slice(0, 38)} · {p.chars.toLocaleString()} chars
            </span>
          ))}
        </div>
      )}
      {step !== 'freezing' && (
        <div className="mt-4 grid gap-2 sm:grid-cols-5">
          {ROLE_ORDER.map((r) => {
            const m = members[r];
            return (
              <div key={r} className="rounded-lg border border-sand-200 p-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-sand-700">
                  {m?.state === 'done' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : m?.state === 'error' ? <X className="h-3.5 w-3.5 text-rose-600" /> : <Loader2 className="h-3.5 w-3.5 animate-spin text-sand-400" />}
                  {ROLE_LABEL[r]}
                </div>
                <div className="mt-1 text-[11px] text-sand-500">
                  {m?.state === 'done' && m.run
                    ? `${m.run.citationStats.verified}/${m.run.citationStats.checked} quotes verified · ${((m.ms ?? 0) / 1000).toFixed(1)}s`
                    : m?.state === 'error'
                      ? m.error?.slice(0, 80)
                      : 'reading the evidence…'}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Results({
  session,
  phase,
  setPhase,
  busy,
  onSession,
  onRerun,
  setError,
}: {
  session: Session;
  phase: 'baseline' | 'after';
  setPhase: (p: 'baseline' | 'after') => void;
  busy: boolean;
  onSession: (s: Session) => void;
  onRerun: (s: Session) => Promise<void>;
  setError: (e: string | null) => void;
}) {
  const yours = session.vendors[0].name;
  const current = phase === 'after' && session.after?.outcome ? session.after : session.baseline;
  const o = current.outcome!;
  const agents = current.agents ?? [];
  const [cell, setCell] = useState<{ vendor: string; req: string } | null>(null);
  const reqs = session.brief.requirements;
  const vendorNames = session.vendors.map((v) => v.name);
  const stats = agents.reduce((a, r) => ({ c: a.c + r.citationStats.checked, v: a.v + r.citationStats.verified, d: a.d + r.citationStats.downgraded }), { c: 0, v: 0, d: 0 });
  const tokens = agents.reduce((a, r) => a + (r.trace.inputTokens ?? 0) + (r.trace.outputTokens ?? 0), 0);
  const ownerVerdict = (vendor: string, req: LiveRequirement) =>
    agents.find((a) => a.role === req.owner)?.vendors.find((v) => v.vendor === vendor)?.requirements.find((r) => r.id === req.id);
  const votesFor = (v: string) => Object.values(o.votes).filter((x) => x === v).length;

  return (
    <section className="mt-10">
      <StepTitle
        n={4}
        title="What the committee decided"
        right={
          session.after?.outcome && (
            <div className="flex rounded-lg border border-sand-200 bg-white p-0.5 text-sm shadow-card">
              {(['baseline', 'after'] as const).map((p) => (
                <button key={p} onClick={() => setPhase(p)} className={cx('rounded-md px-3 py-1', phase === p ? 'bg-sand-900 text-white' : 'text-sand-600 hover:text-sand-900')}>
                  {p === 'baseline' ? 'Before' : 'After your edit'}
                </button>
              ))}
            </div>
          )
        }
      />
      {session.mode === 'replay' && (
        <div className="mb-3 rounded-lg bg-sand-100 px-3 py-2 text-xs text-sand-600">
          Replay of a stored run from the lab ({new Date(session.createdAt).toLocaleDateString()}). Nothing here calls a model. Pick the live template to run your own.
        </div>
      )}
      <div className="rounded-xl border border-sand-200 bg-white shadow-card">
        <div className="flex flex-col gap-4 border-b border-sand-200 p-5 sm:flex-row sm:items-center">
          <div className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-xl', o.result === 'win' ? (o.vendor === yours ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700') : 'bg-amber-50 text-amber-700')}>
            {o.result === 'win' ? <CheckCircle2 className="h-6 w-6" /> : <CircleDashed className="h-6 w-6" />}
          </div>
          <div className="flex-1">
            <div className="text-xl font-semibold text-sand-900">{o.result === 'win' ? `${o.vendor} wins the deal` : 'No decision: the deal stalls'}</div>
            <div className="mt-0.5 text-sm text-sand-600">{whyText(o, yours)}</div>
          </div>
          <div className="grid grid-cols-3 gap-4 text-center sm:text-right">
            <Stat label="quotes verified" value={stats.c ? pct(stats.v / stats.c) : '—'} />
            <Stat label="“met” downgraded" value={String(stats.d)} />
            <Stat label="tokens" value={tokens ? `${(tokens / 1000).toFixed(1)}k` : '—'} />
          </div>
        </div>

        {/* matrix */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-sand-200 text-left text-xs uppercase tracking-wider text-sand-400">
                <th className="px-5 py-3 font-medium">Requirement · owner</th>
                {vendorNames.map((v, i) => (
                  <th key={v} className="px-3 py-3 font-medium">
                    <span className={cx(i === 0 && 'text-ember-700')}>{v}</span>
                    {i === 0 && <span className="ml-1 normal-case tracking-normal text-sand-400">(yours)</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reqs.map((r) => (
                <tr key={r.id} className="border-b border-sand-100">
                  <td className="px-5 py-3">
                    <div className="text-sand-900">{r.text}</div>
                    <div className="text-xs text-sand-400">
                      {r.kind === 'deal_breaker' ? 'Deal-breaker' : 'Must-have'} · {ROLE_LABEL[r.owner]}
                    </div>
                  </td>
                  {vendorNames.map((v) => {
                    const j = ownerVerdict(v, r);
                    const eff = j?.effective ?? 'unclear';
                    return (
                      <td key={v} className="px-3 py-3">
                        <button onClick={() => setCell({ vendor: v, req: r.id })} className={cx('inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ring-1 transition hover:shadow-card', verdictTone(eff))}>
                          {verdictLabel(eff, r.kind)}
                          {j?.status === 'met' && eff !== 'met' && <span title="Said met, but the quote wasn't on the page">*</span>}
                          <Quote className="h-3 w-3 opacity-50" />
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="bg-sand-50/60">
                <td className="px-5 py-3 text-xs font-medium uppercase tracking-wider text-sand-500">Votes</td>
                {vendorNames.map((v) => (
                  <td key={v} className="px-3 py-3 font-mono text-sm text-sand-800">
                    {votesFor(v)}/5
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3 text-xs text-sand-500">
          {ROLE_ORDER.map((r) => (
            <span key={r}>
              {ROLE_LABEL[r]}: <span className="font-medium text-sand-800">{o.votes[r] === 'no_decision' ? 'no decision' : o.votes[r]}</span>
            </span>
          ))}
          <span>* said “met” but the quote wasn’t on the page, so code downgraded it</span>
        </div>
      </div>

      {cell && <CellDrawer session={session} agents={agents} cell={cell} onClose={() => setCell(null)} />}

      {session.mode === 'live' && !session.after?.outcome && (
        <FixPanel session={session} busy={busy} onSession={onSession} onRerun={onRerun} setError={setError} />
      )}
      {session.after?.outcome && <BeforeAfter session={session} />}
      <SharePanel session={session} />
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-mono text-lg font-semibold text-sand-900">{value}</div>
      <div className="text-[11px] text-sand-500">{label}</div>
    </div>
  );
}

function CellDrawer({ session, agents, cell, onClose }: { session: Session; agents: AgentRun[]; cell: { vendor: string; req: string }; onClose: () => void }) {
  const req = session.brief.requirements.find((r) => r.id === cell.req)!;
  const rows = ROLE_ORDER.map((role) => ({ role, j: agents.find((a) => a.role === role)?.vendors.find((v) => v.vendor === cell.vendor)?.requirements.find((r) => r.id === cell.req) }));
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-sand-900/20 backdrop-blur-[1px]" onClick={onClose}>
      <aside className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-lift" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Evidence">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-sand-400">{cell.vendor}</div>
            <div className="mt-1 font-medium text-sand-900">{req.text}</div>
            <div className="text-xs text-sand-500">Owner: {ROLE_LABEL[req.owner]} (their verdict decides)</div>
          </div>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-sand-100" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-5 space-y-3">
          {rows.map(({ role, j }) => (
            <div key={role} className={cx('rounded-lg border p-3', role === req.owner ? 'border-ember-200 bg-ember-50/40' : 'border-sand-200')}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-sand-800">
                  {ROLE_LABEL[role]}
                  {role === req.owner && <span className="ml-1.5 rounded bg-ember-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-ember-700">owner</span>}
                </span>
                {j && <span className={cx('rounded-md px-2 py-0.5 text-xs font-medium ring-1', verdictTone(j.effective))}>{verdictLabel(j.effective, req.kind)}</span>}
              </div>
              {j?.quote ? (
                <blockquote className="mt-2 border-l-2 border-sand-300 pl-3 text-sm italic text-sand-700">“{j.quote}”</blockquote>
              ) : (
                <div className="mt-2 text-sm text-sand-400">No quote given.</div>
              )}
              {j && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className={cx('inline-flex items-center gap-1 rounded px-1.5 py-0.5', j.citation.status.startsWith('verified') ? 'bg-emerald-50 text-emerald-700' : 'bg-sand-100 text-sand-600')}>
                    {j.citation.status.startsWith('verified') ? <ShieldCheck className="h-3 w-3" /> : <CircleAlert className="h-3 w-3" />}
                    {j.citation.status === 'verified' ? 'Quote found on the page' : j.citation.status === 'verified_segments' ? 'Quote found (in parts)' : j.citation.status === 'missing' ? 'No quote' : 'Quote not on the page'}
                  </span>
                  {j.status !== j.effective && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">said “{j.status.replace('_', ' ')}”, downgraded by code</span>}
                  {j.citation.url && !j.citation.url.startsWith('pasted:') && (
                    <a href={j.citation.url} target="_blank" rel="noreferrer" className="text-sand-500 underline underline-offset-2">
                      {j.citation.url.replace(/^https?:\/\//, '').slice(0, 40)}
                    </a>
                  )}
                </div>
              )}
              {j?.note && <div className="mt-2 text-xs text-sand-500">{j.note}</div>}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

function FixPanel({
  session,
  busy,
  onSession,
  onRerun,
  setError,
}: {
  session: Session;
  busy: boolean;
  onSession: (s: Session) => void;
  onRerun: (s: Session) => Promise<void>;
  setError: (e: string | null) => void;
}) {
  const yours = session.vendors[0].name;
  const blockers = (session.baseline.outcome?.blockers ?? []).filter((b) => b.vendor === yours);
  const [drafts, setDrafts] = useState<Record<string, FixDraft & { text: string; original: string; approved: boolean }>>(() =>
    Object.fromEntries((session.fixes ?? []).map((f) => [f.requirement, { ...f, text: `${f.heading}\n${f.paragraph}`, original: `${f.heading}\n${f.paragraph}`, approved: false }])),
  );
  const [loading, setLoading] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const approved = Object.values(drafts).filter((d) => d.approved);
  const placeholders = (t: string) => (t.match(/\[[^\]]+\]/g) ?? []).length;

  async function draft(req: string) {
    setLoading(req);
    setError(null);
    try {
      const d = await api<FixDraft>({ op: 'suggest', sessionId: session.id, requirement: req });
      const text = `${d.heading}\n${d.paragraph}`;
      setDrafts((x) => ({ ...x, [req]: { ...d, text, original: text, approved: false } }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  }

  async function rerun() {
    setRunning(true);
    setError(null);
    try {
      const edits = approved.map((d) => {
        const [heading, ...rest] = d.text.split('\n');
        return { url: d.url, requirement: d.requirement, heading: heading.trim(), paragraph: rest.join(' ').trim(), edited: d.text.trim() !== d.original.trim() };
      });
      await Promise.all(approved.map((d) => api({ op: 'approve', sessionId: session.id, edited: d.text.trim() !== d.original.trim(), placeholdersLeft: placeholders(d.text) })));
      const { session: s } = await api<{ session: Session }>({ op: 'rerun', sessionId: session.id, edits });
      onSession(s);
      await onRerun(s);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  if (!blockers.length)
    return (
      <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
        <span className="font-medium">{yours} has no blockers.</span> No requirement owner blocks you. If you still don’t win, look at the votes: that’s a preference problem, not a proof problem.
      </div>
    );

  return (
    <div className="mt-10">
      <StepTitle n={5} title={`Fix what blocks ${yours}`} />
      <div className="rounded-xl border border-sand-200 bg-white shadow-card">
        <div className="border-b border-sand-200 px-5 py-4 text-sm text-sand-600">
          Foil drafts one proof block per blocker, using only what your pages already say. Anything it would have to invent appears in <span className="rounded bg-amber-100 px-1 font-mono text-amber-800">[brackets]</span> for you to fill or delete. Nothing is tested until you approve it.
        </div>
        <div className="divide-y divide-sand-100">
          {blockers.map((b) => {
            const r = session.brief.requirements.find((x) => x.id === b.requirement)!;
            const d = drafts[b.requirement];
            const left = d ? placeholders(d.text) : 0;
            return (
              <div key={b.requirement} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-sand-900">{r.text}</div>
                    <div className="text-xs text-sand-500">
                      Blocked by {ROLE_LABEL[b.owner]} · {verdictLabel(b.effective, r.kind).toLowerCase()}
                    </div>
                  </div>
                  <button
                    onClick={() => draft(b.requirement)}
                    disabled={!!loading || busy || running}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sand-200 px-3 text-sm font-medium text-sand-800 hover:bg-sand-50 disabled:opacity-50"
                  >
                    {loading === b.requirement ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-ember-500" />}
                    {d ? 'Redraft' : 'Draft a fix'}
                  </button>
                </div>
                {d && (
                  <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_280px]">
                    <div>
                      <textarea
                        value={d.text}
                        onChange={(e) => setDrafts((x) => ({ ...x, [b.requirement]: { ...d, text: e.target.value, approved: false } }))}
                        className="h-36 w-full rounded-lg border border-sand-200 p-3 text-sm leading-relaxed outline-none focus:border-ember-400 focus:ring-2 focus:ring-ember-100"
                        aria-label="Proof paragraph"
                      />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span className={cx('text-xs', left ? 'text-amber-700' : 'text-sand-500')}>
                          {left ? `${left} placeholder${left > 1 ? 's' : ''} to fill or delete` : 'First line is the heading. Added to the top of your page copy.'}
                        </span>
                        <label className={cx('inline-flex items-center gap-2 text-sm font-medium', left ? 'text-sand-400' : 'text-sand-800')}>
                          <input
                            type="checkbox"
                            disabled={left > 0}
                            checked={d.approved}
                            onChange={(e) => setDrafts((x) => ({ ...x, [b.requirement]: { ...d, approved: e.target.checked } }))}
                            className="h-4 w-4 accent-[#3b63f6]"
                          />
                          I approve this copy
                        </label>
                      </div>
                    </div>
                    <div className="rounded-lg bg-sand-50 p-3 text-xs">
                      <div className="font-medium text-sand-700">Grounded in your page</div>
                      <ul className="mt-2 space-y-2">
                        {d.grounding.length ? (
                          d.grounding.map((g, i) => (
                            <li key={i} className="flex gap-1.5">
                              {g.status.startsWith('verified') ? <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" /> : <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />}
                              <span className="italic text-sand-600">“{g.quote}”</span>
                            </li>
                          ))
                        ) : (
                          <li className="text-sand-500">Your page has nothing on this yet, so every fact is a placeholder.</li>
                        )}
                      </ul>
                      {d.why && <div className="mt-3 text-sand-500">{d.why}</div>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex flex-col items-start justify-between gap-3 border-t border-sand-200 bg-sand-50/60 px-5 py-4 sm:flex-row sm:items-center">
          <span className="text-sm text-sand-600">
            Same frozen pages for everyone; only your approved paragraph{approved.length === 1 ? '' : 's'} change{approved.length === 1 ? 's' : ''}. That makes the re-run a controlled test.
          </span>
          <button
            onClick={rerun}
            disabled={!approved.length || running || busy}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-sand-900 px-4 text-sm font-medium text-white hover:bg-sand-800 disabled:bg-sand-300"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
            Re-run with {approved.length} approved edit{approved.length === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}

function BeforeAfter({ session }: { session: Session }) {
  const yours = session.vendors[0].name;
  const b = session.baseline.outcome!;
  const a = session.after!.outcome!;
  const blk = (o: Outcome) => o.blockers.filter((x) => x.vendor === yours);
  const votes = (o: Outcome) => Object.values(o.votes).filter((x) => x === yours).length;
  const reqText = (id: string) => session.brief.requirements.find((r) => r.id === id)?.text ?? id;
  const cleared = blk(b).filter((x) => !blk(a).some((y) => y.requirement === x.requirement));
  const added = blk(a).filter((x) => !blk(b).some((y) => y.requirement === x.requirement));
  const result = (o: Outcome) => (o.result === 'win' ? `${o.vendor} wins` : 'No decision');
  return (
    <div className="mt-10">
      <StepTitle n={6} title="Did the committee move?" />
      <div className="grid gap-3 md:grid-cols-3">
        <Compare label="Result" before={result(b)} after={result(a)} good={a.result === 'win' && a.vendor === yours} />
        <Compare label={`Blockers on ${yours}`} before={String(blk(b).length)} after={String(blk(a).length)} good={blk(a).length < blk(b).length} />
        <Compare label={`Votes for ${yours}`} before={`${votes(b)}/5`} after={`${votes(a)}/5`} good={votes(a) > votes(b)} />
      </div>
      <div className="mt-3 rounded-xl border border-sand-200 bg-white p-5 text-sm shadow-card">
        {cleared.map((x) => (
          <div key={x.requirement} className="flex items-start gap-2 text-emerald-800">
            <Check className="mt-0.5 h-4 w-4 shrink-0" /> {ROLE_LABEL[x.owner]} no longer blocks on “{reqText(x.requirement)}”.
          </div>
        ))}
        {blk(a).map((x) => (
          <div key={x.requirement} className="flex items-start gap-2 text-rose-800">
            <X className="mt-0.5 h-4 w-4 shrink-0" /> {ROLE_LABEL[x.owner]} still blocks on “{reqText(x.requirement)}”{added.includes(x) ? ' (new: the edit backfired here)' : ''}.
          </div>
        ))}
        {(session.approved ?? []).length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sand-500">The approved copy that was tested</summary>
            {session.approved!.map((e, i) => (
              <div key={i} className="mt-2 rounded-lg bg-sand-50 p-3">
                <div className="font-medium text-sand-900">{e.heading}</div>
                <div className="text-sand-700">{e.paragraph}</div>
              </div>
            ))}
          </details>
        )}
        <div className="mt-3 text-xs text-sand-500">
          One run each. Single runs are noisy, which is why the <a href="/lab" className="underline">lab</a> repeats every finding until the confidence interval is clear.
        </div>
      </div>
    </div>
  );
}

function Compare({ label, before, after, good }: { label: string; before: string; after: string; good: boolean }) {
  return (
    <div className="rounded-xl border border-sand-200 bg-white p-4 shadow-card">
      <div className="text-xs uppercase tracking-wider text-sand-400">{label}</div>
      <div className="mt-2 flex items-center gap-2 font-mono text-lg">
        <span className="text-sand-500">{before}</span>
        <ArrowRight className="h-4 w-4 text-sand-300" />
        <span className={cx('font-semibold', good ? 'text-emerald-700' : 'text-sand-900')}>{after}</span>
      </div>
    </div>
  );
}

function SharePanel({ session }: { session: Session }) {
  const [open, setOpen] = useState<'slack' | 'monday' | null>(null);
  const [hook, setHook] = useState('');
  const [token, setToken] = useState('');
  const [board, setBoard] = useState('');
  const [state, setState] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false });
  const link = `${location.origin}/live?s=${session.id}`;
  const md = useMemo(() => markdownFor(session, link), [session, link]);

  async function send() {
    setState({ busy: true });
    try {
      const r = await api<{ url?: string }>(open === 'monday' ? { op: 'push', sessionId: session.id, target: 'monday', token, boardId: board } : { op: 'push', sessionId: session.id, target: 'slack', webhookUrl: hook });
      setState({ busy: false, ok: true, msg: open === 'monday' ? `Item created on your board.${r.url ? '' : ''}` : 'Posted to Slack.' });
      setToken('');
    } catch (e) {
      setState({ busy: false, ok: false, msg: (e as Error).message });
    }
  }
  const copy = async (t: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(t);
      setState({ busy: false, ok: true, msg });
    } catch {
      setState({ busy: false, ok: false, msg: 'Copy failed; select the text manually.' });
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-sand-200 bg-white p-5 shadow-card">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-medium text-sand-900">Send it where the team works</div>
          <div className="text-sm text-sand-500">Tokens and webhooks are used once and never stored.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => copy(link, 'Link copied.')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sand-200 px-3 text-sm hover:bg-sand-50">
            <Link2 className="h-4 w-4" /> Copy link
          </button>
          <button onClick={() => copy(md, 'Markdown copied.')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-sand-200 px-3 text-sm hover:bg-sand-50">
            <ClipboardCopy className="h-4 w-4" /> Copy as Markdown
          </button>
          <button onClick={() => setOpen(open === 'slack' ? null : 'slack')} className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm', open === 'slack' ? 'border-sand-900 bg-sand-900 text-white' : 'border-sand-200 hover:bg-sand-50')}>
            <Send className="h-4 w-4" /> Slack
          </button>
          <button onClick={() => setOpen(open === 'monday' ? null : 'monday')} className={cx('inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm', open === 'monday' ? 'border-sand-900 bg-sand-900 text-white' : 'border-sand-200 hover:bg-sand-50')}>
            <Send className="h-4 w-4" /> monday.com board
          </button>
        </div>
      </div>
      {open && (
        <div className="mt-4 flex flex-col gap-2 rounded-lg bg-sand-50 p-3 sm:flex-row">
          {open === 'slack' ? (
            <input className={input} value={hook} onChange={(e) => setHook(e.target.value)} placeholder="Slack incoming-webhook URL (https://hooks.slack.com/…)" />
          ) : (
            <>
              <input className={input} type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="monday.com API token (Profile → Developers)" autoComplete="off" />
              <input className={cx(input, 'sm:w-48')} value={board} onChange={(e) => setBoard(e.target.value.replace(/\D/g, ''))} placeholder="Board ID (from its URL)" />
            </>
          )}
          <button onClick={send} disabled={state.busy || (open === 'slack' ? !hook : !token || !board)} className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ember-500 px-4 text-sm font-medium text-white hover:bg-ember-600 disabled:bg-ember-300">
            {state.busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send
          </button>
        </div>
      )}
      {state.msg && <div className={cx('mt-3 text-sm', state.ok ? 'text-emerald-700' : 'text-rose-700')}>{state.msg}</div>}
    </div>
  );
}

function markdownFor(s: Session, link: string) {
  const yours = s.vendors[0].name;
  const o = s.baseline.outcome!;
  const req = (id: string) => s.brief.requirements.find((r) => r.id === id)?.text ?? id;
  const lines = [
    `## Foil: ${yours} in front of a buying committee`,
    `**Deal:** ${s.brief.need}`,
    `**Result:** ${o.result === 'win' ? `${o.vendor} wins` : 'No decision'}`,
    '',
    `**What blocks ${yours}:**`,
    ...(o.blockers.filter((b) => b.vendor === yours).map((b) => `- ${ROLE_LABEL[b.owner]}: ${req(b.requirement)}`) || []),
  ];
  if (s.after?.outcome) {
    const a = s.after.outcome;
    lines.push('', `**After ${s.approved?.length ?? 0} approved edit(s):** ${a.result === 'win' ? `${a.vendor} wins` : 'No decision'}, blockers ${o.blockers.filter((b) => b.vendor === yours).length} → ${a.blockers.filter((b) => b.vendor === yours).length}`);
  }
  lines.push('', `[Open the full report](${link})`);
  return lines.join('\n');
}

function Trust({ metrics }: { metrics: Metrics | null }) {
  const m = metrics;
  return (
    <section className="mt-16">
      <StepTitle title="How it’s measured and kept safe" />
      <div className="grid gap-3 md:grid-cols-4">
        <TrustCard title="Usage" lines={[[`${m?.usage.committeeRuns ?? '—'}`, 'committee runs'], [`${m?.usage.agentCalls ?? '—'}`, 'agent calls'], [`${m?.usage.pushes ?? '—'}`, 'sent to Slack / monday']]} />
        <TrustCard title="Quality" lines={[[pct(m?.quality.quotesVerified), 'quotes found on the page'], [`${m?.quality.metDowngraded ?? '—'}`, '“met” downgraded by code'], [pct(m?.quality.draftsEditedByPMM), 'AI drafts edited by a PMM']]} />
        <TrustCard title="Impact" lines={[[`${m?.impact.hoursGivenBack ?? '—'}h`, 'given back'], ['', m?.impact.assumption ?? '']]} />
        <TrustCard
          title="Guardrails"
          lines={[
            [m ? (m.guardrails.live ? 'On' : 'Paused') : '—', 'kill switch'],
            [`${m?.guardrails.dailyCap ?? '—'}/day`, 'free runs, 2 per visitor'],
            ['', 'Access codes are capped and expire. IPs stored only as salted hashes.'],
          ]}
        />
      </div>
      <p className="mt-4 max-w-3xl text-sm leading-relaxed text-sand-500">
        Agents only judge; code decides. A “met” without a quote that exists on the page becomes “unclear”. Requirement owners can block, the economic buyer can veto, and “no decision” is always on the ballot. Accuracy is measured in the <a href="/lab" className="underline">lab</a>: the judge agrees with a PMM answer key 87% of the time (κ 0.73) vs. 77% for a keyword baseline.
      </p>
    </section>
  );
}

function TrustCard({ title, lines }: { title: string; lines: [string, string][] }) {
  return (
    <div className="rounded-xl border border-sand-200 bg-white p-4 shadow-card">
      <div className="text-xs font-semibold uppercase tracking-wider text-sand-400">{title}</div>
      <div className="mt-3 space-y-2">
        {lines.map(([v, l], i) => (
          <div key={i} className="flex items-baseline gap-2">
            {v && <span className="font-mono text-base font-semibold text-sand-900">{v}</span>}
            <span className={cx('text-sm', v ? 'text-sand-500' : 'text-xs leading-relaxed text-sand-500')}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
