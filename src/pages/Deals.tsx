import { Loader2, Plus, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BriefForm } from '../components/deals/BriefForm';
import { PrivateText, failed as toastError, mayUnshare } from '../components/deals/Shared';
import { PageResult } from '../components/result/PageResult';
import { RoutingSlip, type SlipState } from '../components/slip/RoutingSlip';
import { Button, Modal, Segmented, Tabs, Toggle, cx } from '../components/ui';
import { AB, BASELINE, BRIEF, JUDGE, RELIABILITY, REQ_SHORT, ROLE, TOTALS, VENDORS, fmtP, ofN, pct } from '../data/committee';
import { ADDED, EXAMPLE_KINDS, example } from '../data/example';
import { blankNeed, type BriefFields } from '../logic/brief';
import { clearFirstPage, nameFromPage, normalisePage, readFirstPage, saveFirstPage, shortPage } from '../logic/firstPage';
import { CHARGE, TEAMS, TEAM_TESTS } from '../logic/flags';
import { relativeTime } from '../logic/format';
import { sharedPart } from '../logic/team';
import { newDealId, useDeals, type DraftDeal } from '../store/deals';
import { useOnboarding } from '../store/onboarding';
import { toast } from '../store/ui';
import { LiveDeal } from './LiveDeal';
import { testLimit } from '../../api/_lib/plans';
import { api, countAddress, deleteCopies, useCloud } from '../lib/cloud';
import { addShared, dropTest, reserveTest, saveOver, unshareTest, useTeam, useTeamReady } from '../lib/team';

const BIG = 'press inline-flex h-12 items-center justify-center px-6 font-display text-[20px] font-bold';

const TEXT = 'font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 hover:decoration-ember-700';

// ─── List ──────────────────────────────────────────────────────────────────

/** The server first, so a test never leaves the list while its copies stay behind. */
const deleteTest = async (d: DraftDeal) => {
  await deleteCopies(d.id);
  useDeals.getState().deleteDraft(d.id);
};

export function DealsList() {
  const drafts = useDeals((s) => s.drafts);
  const signedIn = useCloud((s) => !!s.account);
  const [doomed, setDoomed] = useState<DraftDeal | null>(null);
  const team = useTeam((s) => s.team);
  const [working, setWorking] = useState(false);
  const comments = team && doomed ? team.comments.filter((c) => c.dealId === doomed.id).length : 0;
  const sharer = doomed?.team && team && doomed.team.sharedBy !== team.me ? team.members.find((m) => m.id === doomed.team?.sharedBy)?.name : null;
  /** Changes something on the server, so the window stays open until that worked. */
  const act = async (fn: (d: DraftDeal) => Promise<void>, title: string) => {
    if (!doomed) return;
    setWorking(true);
    try {
      await fn(doomed);
      toast({ title });
      setDoomed(null);
    } catch (e) {
      toastError(e);
    }
    setWorking(false);
  };
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-extrabold leading-tight text-ember-900">Page tests</h1>
          <p className="mt-1 text-[16px] text-sand-700">Five AI buyers read your page and tell you who would say no, and why.</p>
        </div>
        {drafts.length > 0 && (
          <Link to="/deals/new" className={cx(BIG, 'gap-2 bg-canary-300 text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300')}>
            <Plus className="h-5 w-5" /> New page test
          </Link>
        )}
      </div>

      {drafts.length === 0 ? (
        <section className="mt-8 rounded-[3px] border border-ember-200 bg-white p-6 shadow-card sm:p-10">
          <h2 className="font-display text-[28px] font-extrabold leading-tight text-ember-900">Test your first page</h2>
          <p className="mt-2 max-w-[60ch] text-[16px] leading-relaxed text-sand-800">
            Give Foil a page address. It drafts the buyer and what they need, then tells you who blocks the page and the sentence behind each no.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/deals/new" className={cx(BIG, 'bg-canary-300 text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300')}>Test my page</Link>
            <Link to="/deals/berlin" className={cx(BIG, 'border-2 border-ember-900 text-ember-900 hover:bg-ember-900 hover:text-white')}>See an example</Link>
          </div>
        </section>
      ) : (
        <ul className="mt-8 divide-y divide-ember-100 rounded-[3px] border border-ember-200 bg-white shadow-card">
          {drafts.map((d) => (
            <li key={d.id} className="flex items-center gap-3 pr-3 transition-colors hover:bg-canary-50">
              <Link to={`/deals/${d.id}`} className="grid min-w-0 flex-1 gap-1 px-5 py-4 md:grid-cols-[minmax(0,1fr)_220px_140px] md:items-center md:gap-6">
                <span className="min-w-0">
                  <span className="block text-[17px] font-semibold text-sand-900">{d.name}</span>
                  {d.team && team && <span className="mt-0.5 flex items-center gap-1.5 text-[14px] text-sand-700"><Users className="h-3.5 w-3.5 shrink-0 text-ember-700" aria-hidden /> <span className="min-w-0 truncate">Shared with {team.name}</span></span>}
                  <span className="block truncate text-[14px] text-sand-600">{d.vendors[0]?.url ? shortPage(d.vendors[0].url) : 'No page address yet'}</span>
                </span>
                <span className="min-w-0 text-[14px] text-sand-700">
                  {d.last && (
                    <span className="block font-semibold text-sand-900">
                      {d.last.owner ? `${ROLE[d.last.owner] ?? d.last.owner} blocks in ${d.last.k} of ${d.last.n}` : `Nobody blocks in ${d.last.n} ${d.last.n === 1 ? 'run' : 'runs'}`}
                    </span>
                  )}
                  <span className="block truncate">{d.vendors.map((v) => v.name).filter(Boolean).join(', ')}</span>
                </span>
                <span className="text-[14px] text-sand-600">
                  {d.team ? `Changed ${relativeTime(d.team.at)}${d.team.by === team?.me ? ' by you' : d.team.byName ? ` by ${d.team.byName}` : ''}` : `Saved ${relativeTime(new Date(d.updatedAt ?? d.createdAt).toISOString())}`}
                </span>
              </Link>
              <button
                onClick={() => setDoomed(d)}
                className="press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] text-sand-600 hover:bg-red-50 hover:text-red-600"
                aria-label={`Delete ${d.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="example-row" className="mt-10">
        <h2 id="example-row" className="text-[19px] font-bold text-sand-900">Example</h2>
        <Link to="/deals/berlin" className="mt-3 grid gap-1 rounded-[3px] border border-ember-200 bg-white px-5 py-4 transition-colors hover:bg-canary-50 md:grid-cols-[minmax(0,1fr)_220px_140px] md:items-center md:gap-6">
          <span className="min-w-0">
            <span className="block text-[17px] font-semibold text-sand-900">Berlin analytics, Series B</span>
            <span className="block text-[14px] text-sand-600">Real pages, {TOTALS.committeeRuns} real runs</span>
          </span>
          <span className="text-[14px] text-sand-700">{VENDORS.join(', ')}</span>
          <span className="text-[14px] font-semibold text-sand-900">No vendor chosen</span>
        </Link>
      </section>

      <Modal
        open={!!doomed?.team}
        onClose={() => !working && setDoomed(null)}
        title={`Remove “${doomed?.name ?? ''}” for everyone?`}
        description={`This test is shared with ${team?.name ?? 'your team'}. Removing it deletes it for everyone, with its comments, page copies and runs. You cannot undo this.${sharer ? ` ${sharer} shared it, and keeps it as a test of their own.` : ''}`}
        footer={
          <>
            <Button variant="ghost" data-autofocus disabled={working} onClick={() => setDoomed(null)}>Keep it</Button>
            <Button variant="danger" loading={working} onClick={() => void act(dropTest, `Removed “${doomed?.name}” for everyone`)}>Remove for everyone</Button>
          </>
        }
      >
        {doomed && mayUnshare(doomed, team) && (
          <div className="border-l-4 border-ember-200 pl-4">
            <p className="text-[15px] font-semibold text-sand-900">Only want to stop sharing it?</p>
            <p className="mt-0.5 text-[15px] text-sand-700"><PrivateText comments={comments} /></p>
            <button type="button" disabled={working} className={cx(TEXT, 'mt-1 min-h-11 text-[15px]')} onClick={() => void act(unshareTest, `“${doomed.name}” is private again`)}>Make it private</button>
          </div>
        )}
      </Modal>

      <Modal
        open={!!doomed && !doomed.team}
        onClose={() => !working && setDoomed(null)}
        title={`Delete “${doomed?.name ?? ''}”?`}
        description={
          !signedIn
            ? 'This removes the test from your list. You cannot undo it.'
            : CHARGE
              ? 'This deletes the test, its page copies and every run, here and on our server. You cannot undo it. Reports you made from it stay.'
              : 'This removes the test from your list. The page copies and runs already made stay on our server. Email hello@avivbraun.com to have those deleted too.'
        }
        footer={
          <>
            <Button variant="ghost" data-autofocus disabled={working} onClick={() => setDoomed(null)}>Keep it</Button>
            <Button variant="danger" loading={working} onClick={() => void act(deleteTest, `Deleted “${doomed?.name}”`)}>Delete</Button>
          </>
        }
      />
    </div>
  );
}

// ─── Example ───────────────────────────────────────────────────────────────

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

  const seen = useRef(new Set<SlipState>());
  useEffect(() => {
    if (id !== 'berlin') return;
    if (tab === 'evidence') complete('evidence');
    if (tab === 'slip' || tab === 'edit') seen.current.add(slip);
    if (seen.current.size === 2) complete('slip');
  }, [id, tab, slip, complete]);

  if (draft) return <LiveDeal deal={draft} />;
  if (id !== 'berlin') return <Gone />;

  const ex = example(slip);
  // Both buttons sit at the end of a long result: take the reader, and the keyboard, back to the start of what changed.
  const toResult = () => {
    const el = document.getElementById('result-title');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'center' });
  };
  const toTop = () => {
    const el = document.getElementById('example-title');
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'center' });
  };

  const setTab = (t: Tab) => {
    if (t === 'slip') params.delete('tab');
    else params.set('tab', t);
    setParams(params, { replace: true });
    if (t === 'edit') setSlip('after');
  };

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[13px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Page tests</Link> <span aria-hidden>/</span> Example
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 id="example-title" tabIndex={-1} className="focus-visible:ring-0 focus-visible:ring-offset-0 font-display text-[40px] font-extrabold leading-none text-ember-900">Berlin analytics, Series B</h1>
          <p className="mt-1 max-w-2xl text-[15px] text-sand-600">{BRIEF.buyer}. Choosing between {VENDORS.join(', ')}.</p>
        </div>
      </div>

      <div className="mt-6">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          layoutId="deal-tabs"
          tabs={[
            { value: 'slip', label: 'Result' },
            { value: 'edit', label: 'Added text' },
            { value: 'evidence', label: 'Evidence' },
            { value: 'brief', label: 'Brief' },
          ]}
        />
      </div>

      {tab === 'slip' && (
        <div className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Segmented<SlipState>
              layoutId="example-version"
              value={slip}
              onChange={setSlip}
              options={[
                { value: 'before', label: 'Before the added text' },
                { value: 'after', label: 'After' },
              ]}
            />
            <p className="text-[14px] text-sand-600">Example. Real pages and real runs. The added text is made up.</p>
          </div>
          <PageResult {...ex} kinds={EXAMPLE_KINDS} wasLabel="Before the added text">
            {slip === 'before' ? (
              <>
                <h3 className="text-[18px] font-bold text-sand-900">What we tried next</h3>
                <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
                  We added two paragraphs to a copy of the page, one for each buyer who blocks: “{ADDED.warehouse.title}” and “{ADDED.pricing.title}”. Then we asked the same buyers again.
                </p>
                <Button variant="primary" className="mt-4" onClick={() => { setSlip('after'); toResult(); }}>See what changed</Button>
              </>
            ) : (
              <>
                <h3 className="text-[18px] font-bold text-sand-900">What to do next</h3>
                <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
                  One paragraph worked and one did not. Keep the warehouse paragraph. Rewrite the pricing one to show what this buyer would pay in a year.
                </p>
                <p className="mt-2 max-w-[65ch] text-[15px] leading-relaxed text-sand-700">
                  We ran {AB.rows[0].before.n} runs before and {AB.rows[0].after.n} after, so compare the percentages, not the counts.
                </p>
                <Button className="mt-4" onClick={() => { setTab('edit'); toTop(); }}>Read the added text</Button>
              </>
            )}
          </PageResult>

          <section className="mt-10">
              <h2 className="text-[19px] font-bold text-sand-900">All three vendors, before the added text</h2>
              <p className="mt-1 max-w-[65ch] text-[15px] text-sand-700">How often each buyer blocked each vendor. All {BASELINE.noDecision.n} runs ended with no vendor chosen.</p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b-2 border-ember-700 text-left text-[13px] text-ember-800">
                      <th className="py-2 pr-3 font-semibold">Need and buyer</th>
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
              <p className="mt-2 text-[14px] text-sand-600">A buyer blocks when the page fails their need, or leaves it unclear.</p>
            </section>
        </div>
      )}

      {tab === 'edit' && (
        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,480px)_1fr]">
          <div>
            <RoutingSlip state={slip} onStateChange={setSlip} />
            <p className="mt-5 text-[13px] leading-relaxed text-sand-600">Two buyers blocked PostHog: the technical evaluator, over the warehouse, and procurement, over pricing. We added one paragraph for each to PostHog’s pricing page. The other five pages stayed the same.</p>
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
              <p className="mt-2 text-[13px] text-sand-600">Hypothetical copy. It says nothing about {AB.vendor}’s actual product.</p>
            </section>
            <section>
              <h3 className="text-[18px] font-bold text-sand-900">What changed</h3>
              <ul className="mt-3 divide-y divide-ember-100 border-y border-ember-100">
                {AB.rows.map((r) => (
                  <li key={r.label} className="grid gap-2 py-3.5 sm:grid-cols-[1fr_200px] sm:items-center sm:gap-6">
                    <div>
                      <p className="text-[14px] font-semibold text-sand-900">{r.label}</p>
                      <p className="typed mt-0.5 text-[13px] text-sand-600">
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
                We changed nothing on the Mixpanel and Amplitude pages, and their results did not move. That points to the added text, not chance.
              </p>
            </section>
          </div>
        </div>
      )}

      {tab === 'evidence' && (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {RELIABILITY.map((r) => (
            <section key={r.provider} className="rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
              <h2 className="text-[18px] font-bold text-sand-900">{r.provider === 'gemini' ? 'Gemini' : 'gpt-oss-120b (Groq)'}</h2>
              <dl className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-[13px] text-sand-600">Quotes found on the page</dt>
                  <dd className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(r.quotes.p)}</dd>
                  <dd className="mt-1 text-[12px] text-sand-600">{ofN(r.quotes.k, r.quotes.n)} quotes checked</dd>
                </div>
                <div>
                  <dt className="text-[13px] text-sand-600">Buyers who contradict themselves</dt>
                  <dd className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(r.contradictions.p)}</dd>
                  <dd className="mt-1 text-[12px] text-sand-600">{ofN(r.contradictions.k, r.contradictions.n)} answers</dd>
                </div>
              </dl>
            </section>
          ))}
          <section className="rounded-[3px] border border-ember-200 bg-white p-6 shadow-card md:col-span-2">
            <h2 className="text-[18px] font-bold text-sand-900">Does the AI agree with a product marketer?</h2>
            <p className="mt-1 max-w-[65ch] text-[15px] text-sand-700">A product marketer answered the same {JUDGE.items} questions by hand. This is how often each one gave the same answer.</p>
            <div className="mt-4 grid gap-6 sm:grid-cols-3">
              <div>
                <p className="text-[13px] text-sand-600">Foil’s AI buyers</p>
                <p className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(JUDGE.gemini.agreement)}</p>
                <p className="mt-1 text-[12px] text-sand-600">same answer (κ {JUDGE.gemini.kappa.toFixed(2)})</p>
              </div>
              <div>
                <p className="text-[13px] text-sand-600">Simple keyword search</p>
                <p className="typed mt-1 text-[30px] font-bold leading-none text-sand-500">{pct(JUDGE.keyword.agreement)}</p>
                <p className="mt-1 text-[12px] text-sand-600">same answer (κ {JUDGE.keyword.kappa.toFixed(2)})</p>
              </div>
              <div>
                <p className="text-[13px] text-sand-600">Same answer when asked again</p>
                <p className="typed mt-1 text-[30px] font-bold leading-none text-sand-900">{pct(JUDGE.stable)}</p>
                <p className="mt-1 text-[12px] text-sand-600">across {JUDGE.items} questions</p>
              </div>
            </div>
            <p className="mt-5 text-[14px] leading-relaxed text-sand-700">
              Contradictions never change a result. Code works out the decision from each buyer’s answer on each need, not from which vendor the AI says it likes.{' '}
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
              ['What they need', BRIEF.need],
              ['Budget', BRIEF.budget],
              ['What they use today', BRIEF.statusQuo],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[14px] font-semibold text-sand-600">{k}</dt>
                <dd className="typed mt-1 text-[14px] leading-relaxed text-sand-900">{v}</dd>
              </div>
            ))}
          </dl>
          <div>
            <h2 className="text-[18px] font-bold text-sand-900">What each buyer needs</h2>
            <ul className="mt-3 space-y-3">
              {BRIEF.requirements.map((r) => (
                <li key={r.id} className="rounded-[3px] border border-ember-200 bg-white p-4 shadow-card">
                  <p className="flex items-center gap-2 text-[14px] font-semibold">
                    <span className={r.kind === 'deal_breaker' ? 'text-stamp-red' : 'text-ember-700'}>{r.kind === 'deal_breaker' ? 'Deal-breaker' : 'Must have'}</span>
                    <span className="text-sand-600">·</span>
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

// ─── New page test and edit ────────────────────────────────────────────────

const blankBrief = (page: string | null): BriefFields => {
  const needs = [blankNeed([])];
  while (needs.length < 3) needs.push(blankNeed(needs));
  const name = page ? nameFromPage(page) : '';
  return {
    name: name ? `${name} page test` : '',
    buyer: '',
    need: '',
    budget: '',
    statusQuo: '',
    vendors: [
      { name, url: page ?? '' },
      { name: '', url: '' },
    ],
    requirements: needs,
  };
};

interface Drafted {
  brief: Omit<BriefFields, 'name' | 'vendors'> & { product: string };
}

/** One address in, a drafted brief out. Writing the brief by hand is one click away. */
export function NewDeal() {
  const nav = useNavigate();
  const loc = useLocation();
  const [params] = useSearchParams();
  const byHand = params.get('write') === '1';
  const saveDraft = useDeals((s) => s.saveDraft);
  const held = useDeals((s) => s.drafts.filter((d) => !d.team).length);
  const heldByTeam = useDeals((s) => s.drafts.length) - held;
  const { ready, account } = useCloud();
  const teamReady = useTeamReady();
  const team = useTeam((s) => s.team);
  const complete = useOnboarding((s) => s.complete);
  const setWelcomed = useOnboarding((s) => s.setWelcomed);
  const [waiting] = useState(readFirstPage);
  const [address, setAddress] = useState(waiting ? shortPage(waiting) : '');
  const [bad, setBad] = useState(false);
  const [reading, setReading] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Choosing to write by hand makes a draft still on its way unwelcome.
  const turn = useRef(0);
  const here = useRef(true);
  const auto = useRef(false);
  const cap = testLimit(account);
  const [share, setShare] = useState(true);
  const teamHasRoom = team?.plan === 'team' && heldByTeam < TEAM_TESTS;
  const ownFull = held >= cap;
  /** With no room left in their own plan, a new test can only be a shared one. */
  const sharing = teamHasRoom && (share || ownFull);
  const full = ownFull && !teamHasRoom;
  const canDraft = sharing || (!!account && account.effective !== 'free');
  const [saving, setSaving] = useState(false);

  const draft = async (url: string) => {
    const mine = ++turn.current;
    // They are already testing their own page, so the welcome has nothing to add.
    setWelcomed(true);
    setFailed(null);
    setReading(url);
    const id = newDealId();
    const name = nameFromPage(url);
    try {
      // The team has to know the test before its page is read, because the team's plan pays for that.
      const rev = sharing ? await reserveTest(id, { ...blankBrief(url), createdAt: Date.now() }) : 0;
      const { brief } = await api<Drafted>('/api/runs/draft', { dealId: id, url, name });
      if (mine !== turn.current) {
        // They chose to write it by hand, so nothing will ever show this copy.
        if (!sharing) void deleteCopies(id).catch(() => undefined);
        return;
      }
      const { product, ...rest } = brief;
      clearFirstPage();
      const d = { id, ...rest, name: `${product} page test`, vendors: [{ name: product, url }], drafted: true, createdAt: Date.now() };
      if (sharing) await addShared(d, rev);
      else saveDraft(d);
      complete('page');
      // The run is spent either way, so a draft that lands after the user has left is kept, not lost.
      if (here.current) nav(`/deals/${id}`, { replace: true });
      else toast({ tone: 'success', title: 'Your draft is ready', body: `Open “${product} page test” to check it.` });
    } catch (e) {
      if (mine !== turn.current) return;
      if (!here.current) return;
      setReading(null);
      setFailed(e instanceof Error ? e.message : 'Foil could not draft the brief.');
      requestAnimationFrame(() => document.getElementById('nd-page')?.focus());
    }
  };

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  // The address was typed on the landing page, so do not ask for it twice.
  useEffect(() => {
    // Someone in a team first says whether the team should see this test.
    if (!ready || !teamReady || team || byHand || full || !canDraft || !waiting || auto.current) return;
    auto.current = true;
    void draft(waiting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, teamReady, team, byHand, full, canDraft, waiting]);

  const writeByHand = () => {
    turn.current++;
    setReading(null);
    clearFirstPage();
    nav('/deals/new?write=1', { state: { url: normalisePage(address) } });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const url = normalisePage(address);
    if (!url) {
      setBad(true);
      document.getElementById('nd-page')?.focus();
      return;
    }
    if (canDraft) {
      void draft(url);
      return;
    }
    if (account) {
      writeByHand();
      return;
    }
    saveFirstPage(url);
    countAddress();
    nav('/start?plan=pmm');
  };

  if (!ready || !teamReady) return null;

  const sharedChoice = teamHasRoom && (
    <div className="flex items-start gap-3 border border-ember-200 bg-white p-4">
      <span className="flex h-6 items-center"><Toggle checked={sharing} disabled={ownFull} onChange={setShare} label={`Share with ${team?.name}`} /></span>
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold text-sand-900">Share with {team?.name}</span>
        <span className="block max-w-[58ch] text-[15px] leading-relaxed text-sand-700">
          {ownFull
            ? `Your own plan holds ${cap} private ${cap === 1 ? 'test' : 'tests'}, and you have ${held}. This one is for the whole team.`
            : sharing
              ? 'Everyone in the team can open, change and test it. Runs come from the team’s plan.'
              : 'Only you can see it. Runs come from your own plan. You can share it later.'}
        </span>
      </span>
    </div>
  );

  /** False when they are already on the biggest plan on sale. */
  const bigger = account?.effective !== 'team' && (TEAMS || account?.effective !== 'pmm');
  if (full && !reading) {
    return (
      <Shell crumb="New" title={`Your plan holds ${cap} page ${cap === 1 ? 'test' : 'tests'}`}>
        <p className="mt-2 max-w-[60ch] text-[16px] text-sand-700">
          You already have {held}. Edit or delete one to test another page{bigger ? ', or choose a bigger plan.' : '.'}{team && team.plan === 'team' && ` Your team’s ${TEAM_TESTS} shared tests are taken too.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/deals" className={cx(BIG, 'bg-canary-300 text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300')}>Back to page tests</Link>
          {bigger && <Link to={account ? '/settings/billing' : '/start?plan=pmm'} className={cx(BIG, 'border-2 border-ember-900 text-ember-900 hover:bg-ember-900 hover:text-white')}>{account ? 'See plans' : 'Create your account'}</Link>}
        </div>
      </Shell>
    );
  }

  if (byHand) {
    const url = (loc.state as { url?: string | null } | null)?.url ?? null;
    return (
      <Shell crumb="New" title="Tell the buyers about this deal">
        <p className="mt-1 max-w-[60ch] text-[16px] text-sand-700">
          Not sure what to write? <Link to="/deals/berlin?tab=brief" className={TEXT}>See the example brief</Link>, or <Link to="/deals/new" className={TEXT}>let Foil draft it from your page</Link>.
        </p>
        {sharedChoice && <div className="mt-6">{sharedChoice}</div>}
        <BriefForm
          initial={blankBrief(url)}
          submitLabel="Save and continue"
          onCancel={() => nav('/deals')}
          onSave={(f) => {
            if (saving) return;
            setSaving(true);
            void (async () => {
              const d = { ...f, id: newDealId(), createdAt: Date.now() };
              try {
                if (sharing) await addShared(d, await reserveTest(d.id, sharedPart(d)));
                else saveDraft(d);
              } catch (e) {
                setSaving(false);
                return toastError(e);
              }
              clearFirstPage();
              complete('page');
              toast({ tone: 'success', title: 'Saved', body: account ? 'Next, ask the buyers.' : 'It stays in this browser until you create your account.' });
              nav(`/deals/${d.id}`);
            })();
          }}
        />
      </Shell>
    );
  }

  if (reading) {
    return (
      <Shell crumb="New" title="Reading your page">
        <div role="status" className="mt-6 flex items-start gap-4 border border-ember-200 bg-white p-5 shadow-card sm:p-6">
          <Loader2 className="mt-1 h-5 w-5 shrink-0 animate-spin text-ember-700" aria-hidden />
          <div className="min-w-0">
            <p className="break-all text-[17px] font-semibold text-sand-900">{shortPage(reading)}</p>
            <p className="mt-1 max-w-[58ch] text-[16px] leading-relaxed text-sand-700">Foil reads the page, then drafts who might buy from it and what each buyer needs. You check it before the buyers see it.</p>
          </div>
        </div>
        <button type="button" onClick={writeByHand} className={cx(TEXT, 'mt-4 py-2 text-[15px]')}>Write the brief myself instead</button>
      </Shell>
    );
  }

  return (
    <Shell crumb="New" title="Which page should the buyers read?">
      <form onSubmit={submit} noValidate className="mt-6 max-w-[680px]">
        {failed && (
          <p role="alert" className="mb-5 border-l-4 border-red-500 bg-red-50 px-4 py-3 text-[16px] text-red-700">{failed}</p>
        )}
        <label htmlFor="nd-page" className="text-[16px] font-semibold text-sand-900">Your page address</label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="nd-page"
            inputMode="url"
            autoCapitalize="none"
            autoComplete="url"
            spellCheck={false}
            placeholder="yourcompany.com/pricing"
            className={cx('input h-14 min-w-0 shrink-0 text-[18px] sm:flex-1 sm:shrink', bad && 'input-error')}
            value={address}
            onChange={(e) => { setAddress(e.target.value); setBad(false); }}
            aria-invalid={bad || undefined}
            aria-describedby={bad ? 'nd-page-err' : 'nd-page-hint'}
          />
          <button type="submit" className={cx(BIG, 'h-14 shrink-0 bg-canary-300 text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300')}>{account && !canDraft ? 'Write the brief' : 'Find who says no'}</button>
        </div>
        {bad && <p id="nd-page-err" role="alert" className="mt-2 text-[15px] text-red-600">Enter a public web address, like yourcompany.com/pricing.</p>}
        <p id="nd-page-hint" className="mt-3 max-w-[60ch] text-[15px] leading-relaxed text-sand-700">
          {canDraft
            ? `Foil reads the page and drafts the buyer and their needs. You check the draft first. Drafting counts as 1 of ${sharing ? 'the team’s' : 'your'} monthly runs.`
            : account
              ? <>Drafting from your page needs a trial or a paid plan. <Link to="/settings/billing" className={TEXT}>See plans</Link>, or write the brief yourself.</>
              : 'You create an account next. Then Foil reads the page and drafts the buyer and their needs for you to check.'}
        </p>
        {sharedChoice && <div className="mt-6">{sharedChoice}</div>}
      </form>
      {!(account && !canDraft) && <button type="button" onClick={writeByHand} className={cx(TEXT, 'mt-6 py-2 text-[15px]')}>Write the brief myself</button>}
    </Shell>
  );
}

export function EditDeal() {
  const { id } = useParams();
  const nav = useNavigate();
  const deal = useDeals((s) => s.drafts.find((d) => d.id === id));
  /** The test as it was when this form opened. A teammate may change it before it is saved. */
  const [opened] = useState(() => deal && sharedPart(deal));
  if (!deal) return <Gone />;
  const { id: _id, createdAt: _c, updatedAt: _u, drafted: _d, team: _t, ...fields } = deal;
  return (
    <Shell crumb="Edit" title={`Edit “${deal.name}”`}>
      <p className="mt-1 max-w-[60ch] text-[16px] text-sand-700">If you change the deal or the needs, Foil starts a new result, so old and new answers never mix.</p>
      <BriefForm
        key={deal.id}
        initial={{ ...fields, vendors: fields.vendors.length ? fields.vendors : [{ name: '', url: '' }], requirements: fields.requirements.length ? fields.requirements : [blankNeed([])] }}
        submitLabel="Save changes"
        onCancel={() => nav(`/deals/${deal.id}`)}
        onSave={(f) => {
          saveOver(deal.id, opened ?? sharedPart(deal), f);
          toast({ tone: 'success', title: 'Changes saved' });
          nav(`/deals/${deal.id}`);
        }}
      />
    </Shell>
  );
}

function Shell({ crumb, title, children }: { crumb: string; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[900px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[14px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Page tests</Link> <span aria-hidden>/</span> {crumb}
      </p>
      <h1 className="mt-2 text-balance font-display text-[36px] font-extrabold leading-tight text-ember-900">{title}</h1>
      {children}
    </div>
  );
}

function Gone() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-20 text-center">
      <h1 className="font-display text-[32px] font-extrabold leading-tight text-ember-900">That page test isn’t here</h1>
      <p className="mt-2 text-[16px] text-sand-700">It may have been deleted, or saved in another browser before you signed in.{TEAMS && ' If a teammate shared it with you, they may have taken it out of the team.'}</p>
      <Link to="/deals" className="mt-6 inline-block font-semibold text-ember-700 underline underline-offset-4">Back to page tests</Link>
    </div>
  );
}
