import { ArrowRight, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { HalfToggle, MatchReport, Scoreboard } from '../components/match/MatchDay';
import { RoutingSlip, type SlipState } from '../components/slip/RoutingSlip';
import { Stamp } from '../components/slip/Stamp';
import { Button, Tabs, cx } from '../components/ui';
import { AB, BASELINE, BRIEF, JUDGE, RELIABILITY, REQ_SHORT, ROLE, TOTALS, VENDORS, fmtP, ofN, pct } from '../data/committee';
import { useDeals, type DraftDeal } from '../store/deals';
import { useOnboarding } from '../store/onboarding';
import { toast } from '../store/ui';
import { LiveDeal } from './LiveDeal';
import { useCloud } from '../lib/cloud';

const OWNERS = Object.keys(ROLE).filter((r) => r !== 'economic_buyer');

// ─── List ──────────────────────────────────────────────────────────────────

export function DealsList() {
  const drafts = useDeals((s) => s.drafts);
  const deleteDraft = useDeals((s) => s.deleteDraft);
  const nav = useNavigate();
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[44px] leading-none text-ember-900">Deals</h1>
          <p className="mt-1 text-[15px] text-sand-600">Each deal routes vendor pages past one buying committee.</p>
        </div>
        <Button variant="primary" icon={<Plus className="h-4 w-4" />} onClick={() => nav('/deals/new')}>
          New deal
        </Button>
      </div>

      <div className="mt-8 overflow-hidden rounded-[3px] border border-ember-200 bg-white shadow-card">
        <div className="hidden grid-cols-[1fr_160px_150px_120px] gap-4 border-b-2 border-ember-700 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ember-700 md:grid">
          <span>Deal</span>
          <span>Vendors</span>
          <span>Outcome</span>
          <span className="text-right">Runs</span>
        </div>
        <Link to="/deals/berlin" className="grid gap-3 px-5 py-4 transition-colors hover:bg-canary-50 md:grid-cols-[1fr_160px_150px_120px] md:items-center md:gap-4">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-sand-900">
              Berlin analytics, Series B
              <span className="rounded-[2px] border border-ember-300 px-1.5 py-px text-[11px] font-semibold uppercase tracking-[0.06em] text-ember-700">Sample</span>
            </p>
            <p className="mt-0.5 truncate text-[13px] text-sand-600">{BRIEF.need}</p>
          </div>
          <p className="text-[13.5px] text-sand-700">{VENDORS.join(', ')}</p>
          <div>
            <Stamp verdict="no-decision" size="sm" angle={-4} />
          </div>
          <p className="typed text-[13px] text-sand-700 md:text-right">{TOTALS.committeeRuns} runs</p>
        </Link>
        {drafts.map((d) => (
          <div key={d.id} className="grid gap-3 border-t border-ember-100 px-5 py-4 md:grid-cols-[1fr_160px_150px_120px] md:items-center md:gap-4">
            <div className="min-w-0">
              <Link to={`/deals/${d.id}`} className="text-[15px] font-semibold text-sand-900 underline-offset-4 hover:text-ember-700 hover:underline">{d.name}</Link>
              <p className="mt-0.5 truncate text-[13px] text-sand-600">{d.need || 'No need written yet'}</p>
            </div>
            <p className="text-[13.5px] text-sand-700">{d.vendors.map((v) => v.name).filter(Boolean).join(', ') || '—'}</p>
            <Link to={`/deals/${d.id}`} className="text-[13px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Open and run</Link>
            <div className="flex justify-end">
              <button
                onClick={() => {
                  deleteDraft(d.id);
                  toast({ title: `Deleted “${d.name}”` });
                }}
                className="press inline-flex h-8 w-8 items-center justify-center rounded-[3px] text-sand-500 hover:bg-red-50 hover:text-red-600"
                aria-label={`Delete ${d.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
      {drafts.length === 0 && (
        <p className="mt-5 text-[14px] text-sand-600">
          Your own deals appear here. <Link to="/deals/new" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Write a deal brief</Link> to start one.
        </p>
      )}
    </div>
  );
}

// ─── Sample deal ───────────────────────────────────────────────────────────

type Tab = 'slip' | 'edit' | 'evidence' | 'brief';

function heat(p: number) {
  if (p >= 0.75) return 'bg-red-50 text-red-800';
  if (p >= 0.4) return 'bg-canary-100 text-amber-800';
  return 'bg-emerald-50 text-emerald-800';
}

function Bar({ value, tone }: { value: number; tone: 'before' | 'after' }) {
  return (
    <div className="h-2 w-full rounded-[1px] bg-ember-50">
      <div className={cx('h-2 rounded-[1px]', tone === 'before' ? 'bg-sand-400' : 'bg-ember-700')} style={{ width: `${Math.max(value * 100, 1.5)}%` }} />
    </div>
  );
}

export function DealView() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'slip';
  const complete = useOnboarding((s) => s.complete);
  const [slip, setSlip] = useState<SlipState>(tab === 'edit' ? 'after' : 'before');
  const draft = useDeals((s) => s.drafts.find((d) => d.id === id));

  useEffect(() => {
    complete(tab === 'edit' ? 'edit' : tab === 'evidence' ? 'evidence' : 'slip');
  }, [tab, complete]);

  if (draft) return <LiveDeal deal={draft} />;
  if (id !== 'berlin') {
    return (
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <h1 className="display text-[28px] font-semibold text-ember-900">That deal isn’t on file</h1>
        <p className="mt-2 text-sand-600">It may have been deleted, or saved in another browser before you signed in.</p>
        <Link to="/deals" className="mt-6 inline-block font-semibold text-ember-700 underline underline-offset-4">Back to deals</Link>
      </div>
    );
  }

  const setTab = (t: Tab) => {
    if (t === 'slip') params.delete('tab');
    else params.set('tab', t);
    setParams(params, { replace: true });
    if (t === 'edit') setSlip('after');
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[13px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Deals</Link> <span aria-hidden>/</span> Sample
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[44px] leading-none text-ember-900">Berlin analytics, Series B</h1>
          <p className="mt-1 max-w-2xl text-[15px] text-sand-600">{BRIEF.buyer}. Choosing between {VENDORS.join(', ')}.</p>
        </div>
        <p className="typed text-[13px] text-sand-600">{TOTALS.committeeRuns} committee runs · {TOTALS.agentCalls} agent calls</p>
      </div>

      <div className="mt-6">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          layoutId="deal-tabs"
          tabs={[
            { value: 'slip', label: 'Match report' },
            { value: 'edit', label: 'The edit' },
            { value: 'evidence', label: 'Evidence' },
            { value: 'brief', label: 'Team sheet' },
          ]}
        />
      </div>

      {tab === 'slip' && (
        <section aria-label="Match report" className="mt-8 bg-ember-900 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <Scoreboard half={slip === 'before' ? 'first' : 'second'} />
            <HalfToggle half={slip === 'before' ? 'first' : 'second'} onChange={(h) => setSlip(h === 'first' ? 'before' : 'after')} />
          </div>
          <MatchReport half={slip === 'before' ? 'first' : 'second'} />
        </section>
      )}

      {tab === 'slip' && (
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,480px)_1fr]">
          <RoutingSlip state={slip} onStateChange={setSlip} />
          <div className="space-y-8">
            <section>
              <h2 className="text-[18px] font-bold text-sand-900">On the live pages, nobody wins.</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-sand-700">
                All {BASELINE.noDecision.n} committees ended in no decision. What blocks every vendor is missing proof of two things: <strong>works with our warehouse</strong> and <strong>predictable pricing</strong>. That is a messaging gap before it is a product gap.
              </p>
            </section>
            <section>
              <h3 className="label">Who blocks whom, share of runs</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b-2 border-ember-700 text-left text-[11px] uppercase tracking-[0.06em] text-ember-700">
                      <th className="py-2 pr-3 font-semibold">Requirement · desk</th>
                      {VENDORS.map((v) => (
                        <th key={v} className="px-2 py-2 text-center font-semibold">{v}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {BASELINE.matrix.map((m) => (
                      <tr key={m.req} className="border-b border-ember-100">
                        <td className="py-2.5 pr-3">
                          <span className="font-semibold text-sand-900">{REQ_SHORT[m.req]}</span>
                          <span className="block text-[12px] text-sand-600">{ROLE[m.owner]}</span>
                        </td>
                        {m.cells.map((c) => (
                          <td key={c.vendor} className="px-1.5 py-1.5">
                            <span className={cx('typed block rounded-[2px] px-2 py-1.5 text-center font-bold', heat(c.blocked.p))} title={`${ofN(c.blocked.k, c.blocked.n)} runs blocked`}>
                              {pct(c.blocked.p)}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[12.5px] text-sand-600">A desk blocks when its requirement is not met, or unclear: the owner does not accept “unclear”.</p>
            </section>
            <div className="border-l-4 border-canary-300 bg-white p-4 shadow-card">
              <p className="text-[14.5px] text-sand-900">
                Next: see what two added paragraphs do to {AB.vendor}’s result.
              </p>
              <button onClick={() => setTab('edit')} className="press mt-3 inline-flex items-center gap-2 text-[14px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">
                Open the edit test <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'edit' && (
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,480px)_1fr]">
          <div>
            <RoutingSlip state={slip} onStateChange={setSlip} />
            <p className="mt-5 text-[13px] leading-relaxed text-sand-600">{AB.rationale}</p>
          </div>
          <div className="space-y-8">
            <section>
              <h2 className="text-[18px] font-bold text-sand-900">Added to {AB.vendor}’s pricing page</h2>
              <div className="mt-3 rounded-[2px] border border-ember-200 bg-white p-5">
                {AB.insert.split('\n').map((line, i) =>
                  i % 2 === 0 ? (
                    <p key={i} className={cx('text-[15px] font-bold text-sand-900', i > 0 && 'mt-4')}>{line}</p>
                  ) : (
                    <p key={i} className="typed mt-1.5 text-[13.5px] leading-relaxed text-sand-800">{line}</p>
                  ),
                )}
              </div>
              <p className="mt-2 text-[12.5px] text-sand-600">Hypothetical copy. It says nothing about {AB.vendor}’s actual product.</p>
            </section>
            <section>
              <h3 className="label">What moved</h3>
              <ul className="mt-3 divide-y divide-ember-100 border-y border-ember-100">
                {AB.rows.map((r) => (
                  <li key={r.label} className="grid gap-2 py-3.5 sm:grid-cols-[1fr_200px] sm:items-center sm:gap-6">
                    <div>
                      <p className="text-[14px] font-semibold text-sand-900">{r.label}</p>
                      <p className="typed mt-0.5 text-[12.5px] text-sand-600">
                        {pct(r.before.p)} → {pct(r.after.p)} · {r.p > 0.99 ? 'no change' : fmtP(r.p)}
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <Bar value={r.before.p} tone="before" />
                      <Bar value={r.after.p} tone="after" />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-2 flex items-center gap-4 text-[12px] text-sand-600">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-[1px] bg-sand-400" /> Live page, {BASELINE.runs} runs</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-4 rounded-[1px] bg-ember-700" /> Edited page, {AB.rows[0].after.n} runs</span>
              </p>
              <p className="mt-4 text-[14px] leading-relaxed text-sand-700">
                Mixpanel and Amplitude were not edited and did not move, so the change comes from the copy, not from run-to-run noise.
              </p>
            </section>
          </div>
        </div>
      )}

      {tab === 'evidence' && (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {RELIABILITY.map((r) => (
            <section key={r.provider} className="rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
              <h2 className="form-title text-[14px] text-ember-800">{r.provider === 'gemini' ? 'Gemini' : 'gpt-oss-120b (Groq)'}</h2>
              <dl className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-[13px] text-sand-600">Quotes found on the page</dt>
                  <dd className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(r.quotes.p)}</dd>
                  <dd className="mt-1 text-[12px] text-sand-600">{ofN(r.quotes.k, r.quotes.n)} quotes</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-sand-600">Self-contradictions</dt>
                  <dd className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(r.contradictions.p)}</dd>
                  <dd className="mt-1 text-[12px] text-sand-600">{ofN(r.contradictions.k, r.contradictions.n)} verdicts</dd>
                </div>
              </dl>
            </section>
          ))}
          <section className="rounded-[3px] border border-ember-200 bg-white p-6 shadow-card md:col-span-2">
            <h2 className="form-title text-[14px] text-ember-800">Judge vs. a product marketer’s answer key</h2>
            <div className="mt-4 grid gap-6 sm:grid-cols-3">
              <div>
                <p className="text-[13px] text-sand-600">AI judge</p>
                <p className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(JUDGE.gemini.agreement)}</p>
                <p className="mt-1 text-[12px] text-sand-600">agreement · κ {JUDGE.gemini.kappa.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-[13px] text-sand-600">Keyword baseline</p>
                <p className="typed mt-1 text-[30px] font-bold leading-none text-sand-500">{pct(JUDGE.keyword.agreement)}</p>
                <p className="mt-1 text-[12px] text-sand-600">agreement · κ {JUDGE.keyword.kappa.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-[13px] text-sand-600">Same verdict on repeat</p>
                <p className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(JUDGE.stable)}</p>
                <p className="mt-1 text-[12px] text-sand-600">of {JUDGE.items} items</p>
              </div>
            </div>
            <p className="mt-5 text-[14px] leading-relaxed text-sand-700">
              Contradictions never change an outcome: the decision is computed by code from each desk’s per-requirement verdicts, not from what a model says it prefers.{' '}
              <Link to="/lab" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Full method and data</Link>
            </p>
          </section>
        </div>
      )}

      {tab === 'brief' && (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1fr]">
          <dl className="space-y-5 rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
            {[
              ['Buyer', BRIEF.buyer],
              ['Need', BRIEF.need],
              ['Budget', BRIEF.budget],
              ['Status quo', BRIEF.statusQuo],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="label">{k}</dt>
                <dd className="typed mt-1 text-[14px] leading-relaxed text-sand-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h2 className="label">Requirements and who owns them</h2>
            <ul className="mt-3 space-y-3">
              {BRIEF.requirements.map((r) => (
                <li key={r.id} className="rounded-[3px] border border-ember-200 bg-white p-4 shadow-card">
                  <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em]">
                    <span className={r.kind === 'deal_breaker' ? 'text-stamp-red' : 'text-ember-700'}>{r.kind === 'deal_breaker' ? 'Deal-breaker' : 'Must have'}</span>
                    <span className="text-sand-400">·</span>
                    <span className="text-sand-600">{ROLE[r.owner]}</span>
                  </p>
                  <p className="mt-1.5 text-[14.5px] text-sand-900">{r.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── New deal ──────────────────────────────────────────────────────────────

const blankReq = (i: number) => ({ id: `R${i + 1}`, text: '', owner: OWNERS[i % OWNERS.length], kind: 'must_have' as const });

const DEAL_LIMIT: Record<string, number> = { free: 1, pmm: 3, team: 10 };

export function NewDeal() {
  const nav = useNavigate();
  const saveDraft = useDeals((s) => s.saveDraft);
  const drafts = useDeals((s) => s.drafts);
  const account = useCloud((s) => s.account);
  const [form, setForm] = useState<Omit<DraftDeal, 'id' | 'createdAt'>>({
    name: '',
    buyer: '',
    need: '',
    budget: '',
    statusQuo: '',
    vendors: [
      { name: '', url: '' },
      { name: '', url: '' },
    ],
    requirements: [0, 1, 2].map(blankReq),
  });
  const [err, setErr] = useState<Record<string, string>>({});

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (form.name.trim().length < 2) next.name = 'Name the deal, e.g. “Berlin analytics”.';
    if (!form.vendors.some((v) => v.name.trim())) next.vendors = 'Add at least one vendor, usually you and a competitor.';
    if (!form.requirements.some((r) => r.text.trim())) next.requirements = 'Add at least one requirement and the desk that owns it.';
    setErr(next);
    if (Object.keys(next).length) return;
    const cap = account ? (DEAL_LIMIT[account.effective] ?? 1) : 1;
    if (drafts.length >= cap) {
      toast({ tone: 'error', title: `Your plan holds ${cap} ${cap === 1 ? 'deal' : 'deals'}`, body: 'Delete one, or upgrade in Settings → Billing.' });
      return;
    }
    const d = saveDraft({ ...form, requirements: form.requirements.filter((r) => r.text.trim()), vendors: form.vendors.filter((v) => v.name.trim()) });
    toast({ tone: 'success', title: `Brief saved: ${d.name}`, body: 'Next: freeze the pages and run the committee.' });
    nav(`/deals/${d.id}`);
  };

  return (
    <div className="mx-auto max-w-[900px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[13px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Deals</Link> <span aria-hidden>/</span> New
      </p>
      <h1 className="display mt-2 text-[34px] font-semibold leading-tight text-ember-900">Write the deal brief</h1>
      <p className="mt-1 max-w-2xl text-[15px] text-sand-600">
        The committee only knows what you put here. Give every requirement an owner: that desk blocks the deal when the page does not prove it.
      </p>

      <div role="note" className="mt-6 rounded-[2px] border border-canary-400 bg-canary-50 px-4 py-3 text-[13.5px] text-sand-800">
        Put your own product first in the vendor list, and use pricing or product pages: they carry the most signal. The <Link to="/deals/berlin" className="font-semibold text-ember-700 underline underline-offset-4">Berlin sample</Link> shows what a finished deal looks like.
      </div>

      <form onSubmit={submit} noValidate className="mt-8 space-y-8">
        <section className="space-y-4 rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
          <div>
            <label htmlFor="nd-name" className="label">Deal name</label>
            <input id="nd-name" className={cx('input mt-1.5', err.name && 'input-error')} value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Berlin analytics" />
            {err.name && <p className="mt-1 text-[13px] text-red-600">{err.name}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              ['buyer', 'Buyer', 'Series B SaaS, ~120 people, EU customers'],
              ['need', 'What they need', 'Product analytics PMs can use without SQL'],
              ['budget', 'Budget', '$30k–$60k a year, predictable'],
              ['statusQuo', 'Status quo', 'SQL dashboards kept by one analyst'],
            ] as const).map(([k, l, ph]) => (
              <div key={k}>
                <label htmlFor={`nd-${k}`} className="label">{l}</label>
                <input id={`nd-${k}`} className="input mt-1.5" value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder={ph} />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
          <h2 className="form-title text-[14px] text-ember-800">Vendors</h2>
          <p className="mt-1 text-[13.5px] text-sand-600">Usually you and the two competitors you lose to most. Pricing pages carry the most signal.</p>
          <div className="mt-4 space-y-3">
            {form.vendors.map((v, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[200px_1fr]">
                <input aria-label={`Vendor ${i + 1} name`} className="input" placeholder="Vendor name" value={v.name} onChange={(e) => set('vendors', form.vendors.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input aria-label={`Vendor ${i + 1} page URL`} className="input" placeholder="https://… pricing page" value={v.url} onChange={(e) => set('vendors', form.vendors.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
              </div>
            ))}
          </div>
          {err.vendors && <p className="mt-2 text-[13px] text-red-600">{err.vendors}</p>}
          {form.vendors.length < 4 && (
            <button type="button" onClick={() => set('vendors', [...form.vendors, { name: '', url: '' }])} className="press mt-3 text-[13.5px] font-semibold text-ember-700 hover:underline">
              + Add vendor
            </button>
          )}
        </section>

        <section className="rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
          <h2 className="form-title text-[14px] text-ember-800">Requirements</h2>
          <p className="mt-1 text-[13.5px] text-sand-600">Write each one as the buyer would say it. Mark a deal-breaker when failing it ends the deal outright.</p>
          <div className="mt-4 space-y-3">
            {form.requirements.map((r, i) => (
              <div key={r.id} className="grid gap-3 sm:grid-cols-[1fr_180px_150px]">
                <input aria-label={`Requirement ${i + 1}`} className="input" placeholder="e.g. EU data hosting" value={r.text} onChange={(e) => set('requirements', form.requirements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                <select aria-label={`Requirement ${i + 1} owner`} className="input" value={r.owner} onChange={(e) => set('requirements', form.requirements.map((x, j) => (j === i ? { ...x, owner: e.target.value } : x)))}>
                  {OWNERS.map((o) => (
                    <option key={o} value={o}>{ROLE[o]}</option>
                  ))}
                </select>
                <select aria-label={`Requirement ${i + 1} kind`} className="input" value={r.kind} onChange={(e) => set('requirements', form.requirements.map((x, j) => (j === i ? { ...x, kind: e.target.value as DraftDeal['requirements'][number]['kind'] } : x)))}>
                  <option value="must_have">Must have</option>
                  <option value="deal_breaker">Deal-breaker</option>
                </select>
              </div>
            ))}
          </div>
          {err.requirements && <p className="mt-2 text-[13px] text-red-600">{err.requirements}</p>}
          {form.requirements.length < 6 && (
            <button type="button" onClick={() => set('requirements', [...form.requirements, blankReq(form.requirements.length)])} className="press mt-3 text-[13.5px] font-semibold text-ember-700 hover:underline">
              + Add requirement
            </button>
          )}
        </section>

        <div className="flex justify-end gap-3">
          <Button variant="ghost" type="button" onClick={() => nav('/deals')}>Cancel</Button>
          <Button variant="primary" type="submit">Save brief</Button>
        </div>
      </form>
    </div>
  );
}
