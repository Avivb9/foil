import { AlertTriangle, Link2, Loader2, Pencil, RefreshCw, Square } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { RoleKey } from '../../api/_lib/agent';
import { SEATS, STANDARD, type Panel } from '../../api/_lib/buyers';
import { BriefReview } from '../components/deals/BriefReview';
import { Comments, goToComment } from '../components/deals/Comments';
import { ShareWithTeam, SharedLine } from '../components/deals/Shared';
import { ACTION, ACTION_QUIET, LINK } from '../components/result/actions';
import { BeforeAfter, CallTag } from '../components/result/BeforeAfter';
import { EditPanel } from '../components/result/EditPanel';
import { Evidence } from '../components/result/Evidence';
import { Method, readable, rowsOf, type PageRow } from '../components/result/Method';
import { TheDeal } from '../components/result/TheDeal';
import { PageResult } from '../components/result/PageResult';
import { Button, Tabs, cx } from '../components/ui';
import { ROLE, theBuyer } from '../data/committee';
import { runLimit } from '../../api/_lib/plans';
import { api, supabase, usageThisMonth, useCloud } from '../lib/cloud';
import { useTeam, useTeamReady } from '../lib/team';
import { briefOf, useRuns } from '../lib/useRuns';
import { relativeTime } from '../logic/format';
import { editForReport } from '../logic/pageReport';
import { EDIT_RUNS, FULL_RUNS, QUICK_RUNS, askedIn, blockingEvidence, buyersFor, earlierRuns, editTests, inTurns, isEarly, kOfN, method, publishedOnly, resultOn, runsOf, summarise, versionsIn, type Run, type SavedCopy } from '../logic/pageTest';
import { pagesChanged } from '../logic/brief';
import type { CommentAbout } from '../logic/team';
import { useApp } from '../store/app';
import { useDeals, type DraftDeal, type EditDraft } from '../store/deals';

const WHY: Record<string, string> = {
  majority: 'a majority backed one vendor',
  no_eligible_vendor: 'every vendor was blocked by at least one buyer',
  no_majority: 'no vendor won a majority',
  economic_buyer_veto: 'the economic buyer vetoed',
};

/** What a buyer is and asks for, without the version. */
const seat = (p: Panel | undefined, r: RoleKey) => {
  const b = p?.[r];
  const { who, cares, no } = b ?? STANDARD[r];
  return [who, cares, no, (b?.always ?? []).map((n) => n.text)];
};
const REAL: Record<string, string> = { economic_buyer: 'economic buyer', technical_evaluator: 'technical evaluator', champion: 'champion', procurement: 'procurement team', security_legal: 'security team' };
const HEAD_BTN = 'press inline-flex h-10 items-center gap-2 rounded-[3px] border border-ember-700 bg-white px-4 text-[14px] font-semibold text-ember-700 hover:bg-ember-50';
const TABS = ['result', 'evidence', 'deal'] as const;
type Tab = (typeof TABS)[number];
const pctOf = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
/** Older copies hold short technical notes instead of a sentence. Those stay hidden. */
const reason = (p: PageRow) => (p.error?.endsWith('.') ? p.error : '');
const minutes = (n: number) => {
  const m = Math.max(1, Math.round((n * 20) / 60));
  return `about ${m} ${m === 1 ? 'minute' : 'minutes'}`;
};

export function LiveDeal({ deal: saved }: { deal: DraftDeal }) {
  // The buyers belong to the workspace, so a change to one of them reaches every test.
  const panel = useApp((s) => s.panel);
  const deal = useMemo<DraftDeal>(() => (Object.keys(panel).length ? { ...saved, buyers: panel } : saved), [saved, panel]);
  const { ready, session, account } = useCloud();
  const reviewDraft = useDeals((s) => s.reviewDraft);
  const noteEdit = useDeals((s) => s.noteEdit);
  const createPageReport = useApp((s) => s.createPageReport);
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [data, setData] = useState<{ snapshots: SavedCopy[]; runs: Run[] } | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [reading, setReading] = useState(false);
  const [used, setUsed] = useState<number | null>(null);
  const [extra, setExtra] = useState(5);
  /** The edit whose before and after is on screen. The newest one unless another was picked. */
  const [shown, setShown] = useState<string | null>(null);
  const stopBtn = useRef<HTMLButtonElement>(null);
  /** On a shared test the team owner's plan pays, and everyone sees the same runs. */
  const shared = !!saved.team;
  const teamReady = useTeamReady();
  const team = useTeam((s) => s.team);
  const canRun = shared ? team?.plan === 'team' : !!account && account.effective !== 'free';
  const [about, setAbout] = useState<CommentAbout | null>(null);

  const load = useCallback(async () => {
    if (!account) return;
    const { data: d, error } = await supabase.rpc(shared ? 'saas_foil_team_runs' : 'saas_foil_runs', { p_deal: deal.id });
    setLoadErr(!!error);
    if (!error) setData(d as { snapshots: SavedCopy[]; runs: Run[] });
  }, [account, deal.id, shared]);
  const runner = useRuns(deal.id, canRun, shared ? (team?.me ?? '') : null, async (n) => {
    if (n !== undefined) setUsed(n);
    await load();
  });
  const { progress, note, err, setNote, setErr } = runner;
  const busy = reading || !!progress;
  /** How many copies and runs the team has of this test. When a teammate adds one, this page shows it. */
  const work = shared ? (team?.work[deal.id] ?? 0) : 0;
  useEffect(() => {
    void load();
  }, [load, work]);
  useEffect(() => {
    if (shared) setUsed(null);
    else if (account) usageThisMonth().then(setUsed).catch(() => setUsed(null));
  }, [account, shared]);
  useEffect(() => {
    document.title = `${deal.name} | Foil`;
  }, [deal.name]);
  const running = !!progress;
  useEffect(() => {
    if (running && runner.pressed.current) stopBtn.current?.focus();
  }, [running, runner.pressed]);

  const copies = useMemo(() => publishedOnly(data?.snapshots ?? []), [data]);
  const snapshot = copies.at(-1) ?? null;
  const { runs, asked, previous, versus, dated } = useMemo(() => resultOn(data?.runs ?? [], copies, deal), [data, copies, deal]);
  const prevRuns = useMemo(() => (data ? earlierRuns(data.runs, copies, deal) : []), [data, copies, deal]);
  const edits = useMemo(() => (data && snapshot ? editTests(data.snapshots, data.runs, snapshot, deal) : []), [data, snapshot, deal]);
  const fillers = useMemo(() => (data && snapshot ? editTests(data.snapshots, data.runs, snapshot, deal, true) : []), [data, snapshot, deal]);
  const edited = edits.find((e) => e.id === shown) ?? edits.find((e) => e.after.n > 0) ?? null;
  const sum = useMemo(() => summarise(runs), [runs]);
  const mine = deal.vendors[0]?.name;
  const buyers = useMemo(() => (mine ? buyersFor(runs, mine, asked, previous) : []), [runs, previous, mine, asked]);
  // The list of tests shows the latest answer, so keep it with the test.
  const noteResult = useDeals((s) => s.noteResult);
  // A teammate may have added runs that this page has not read yet. Their note is newer than anything known here.
  const loaded = !!data && data.snapshots.length + data.runs.length >= work;
  const lastOwner = buyers[0]?.blocked.k ? buyers[0].id : null;
  const lastK = buyers[0]?.blocked.k ?? 0;
  useEffect(() => {
    if (!loaded) return;
    const was = deal.last;
    if (!sum.n) {
      if (was) noteResult(deal.id, undefined);
    } else if (was?.owner !== lastOwner || was.k !== lastK || was.n !== sum.n) noteResult(deal.id, { owner: lastOwner, k: lastK, n: sum.n });
  }, [loaded, sum.n, lastOwner, lastK, deal.id, deal.last, noteResult]);
  const kinds = useMemo(() => Object.fromEntries(asked.map((r) => [r.id, r.kind])), [asked]);
  const versions = useMemo(() => Object.fromEntries(SEATS.map((role) => [role, versionsIn(runs, role)]).filter(([, v]) => (v as number[]).some((x) => x > 1)).map(([role, v]) => [role, `Your version ${(v as number[]).join(' and ')} of this buyer`])), [runs]);
  /** Buyers changed since the answers on screen, by name. */
  const changed = useMemo(() => (dated ? SEATS.filter((r) => JSON.stringify(seat(runs[0]?.brief?.buyers, r)) !== JSON.stringify(seat(deal.buyers, r))) : []), [dated, runs, deal.buyers]);
  const oldBriefRuns = data && snapshot ? data.runs.filter((r) => r.snapshotId === snapshot.id).length - runs.length : 0;
  const stale = !!snapshot && pagesChanged(deal.vendors, snapshot.vendors);
  const missingUrls = deal.vendors.filter((v) => v.name && !v.url.trim());
  const reviewing = !!deal.drafted && sum.n === 0;
  const limit = shared ? (team?.limit ?? 0) : runLimit(account);
  const spent = shared ? (team ? Math.max(team.used, used ?? 0) : null) : used;
  const left = spent === null ? null : Math.max(0, limit - spent);
  const blocked = busy || !data || !canRun || missingUrls.length > 0 || left === 0;

  /** Saves a fresh copy of the pages. Null when it did not work; the reason is on screen. */
  const read = async (vendors: DraftDeal['vendors']): Promise<{ id: string; changed: boolean; pages: PageRow[] } | null> => {
    setReading(true);
    try {
      const r = await api<{ snapshotId: string; changed: boolean; pages: PageRow[] }>('/api/runs/freeze', { dealId: deal.id, vendors, previousId: snapshot?.id });
      await load();
      return { id: r.snapshotId, changed: r.changed, pages: r.pages };
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not read the pages. Try again.');
      return null;
    } finally {
      setReading(false);
    }
  };

  const readAgain = async () => {
    setErr(null);
    setNote(null);
    const r = await read(deal.vendors);
    if (r && !r.changed) setNote('The words on your pages have not changed since the last copy, so this result still stands.');
    requestAnimationFrame(() => document.getElementById(r?.changed ? 'start-title' : 'result-title')?.focus());
  };

  const ask = async (count: number, d: DraftDeal = deal) => {
    setErr(null);
    setNote(null);
    let id = snapshot?.id;
    let pages = snapshot ? rowsOf(snapshot) : [];
    if (!snapshot || pagesChanged(d.vendors, snapshot.vendors)) {
      const r = await read(d.vendors);
      if (!r) return;
      ({ id, pages } = r);
    }
    // Without your own page every buyer would "block", and that would say nothing about the page.
    if (!pages.some((p) => p.vendor === d.vendors[0]?.name && readable(p))) {
      setErr('Foil could not read your page, so the buyers were not asked. Check the address, and that the page is public.');
      return;
    }
    await go(d, Array<string>(count).fill(id!), 'result-title');
  };

  /** Asks the buyers, then puts the reader at the answer. */
  const go = async (d: DraftDeal, queue: string[], then: string) => {
    await runner.run(d, queue);
    // After Stop, the button is gone and so is the reader's place. Someone who moved on is left alone.
    window.setTimeout(() => {
      if (!runner.stopped.current || document.activeElement === document.body) document.getElementById(then)?.focus();
    }, 60);
  };

  /** Saves a copy of the page with the new words, then asks the same buyers. Returns what went wrong, if anything did. */
  const testEdit = async (e: EditDraft): Promise<string | null> => {
    if (!snapshot) return 'Read the pages first.';
    setErr(null);
    setNote(null);
    try {
      const { snapshotId } = await api<{ snapshotId: string }>('/api/runs/edit', { dealId: deal.id, snapshotId: snapshot.id, url: e.url, edit: e, brief: briefOf(deal) });
      setShown(snapshotId);
      void go(deal, Array<string>(EDIT_RUNS).fill(snapshotId), 'edit-title');
      return null;
    } catch (x) {
      return x instanceof Error ? x.message : 'Foil could not save your edit. Try again in a minute.';
    }
  };

  if (!ready || (shared && !teamReady)) return null;
  // Without a plan nothing new can run. Results that are already there stay open.
  const paused = !canRun && !shared;
  if (paused && account && !data && !loadErr) return null;
  const locked = paused && sum.n === 0 && !loadErr;

  /** Asks the same buyers about a copy with a paragraph that says nothing. */
  const checkBuyers = async (needId: string): Promise<string | null> => {
    if (!snapshot) return 'Read the pages first.';
    setErr(null);
    setNote(null);
    try {
      const { snapshotId } = await api<{ snapshotId: string }>('/api/runs/edit', { dealId: deal.id, snapshotId: snapshot.id, edit: { need: needId, filler: true }, brief: briefOf(deal) });
      void go(deal, Array<string>(EDIT_RUNS).fill(snapshotId), 'filler-title');
      return null;
    } catch (x) {
      return x instanceof Error ? x.message : 'Foil could not start this check. Try again in a minute.';
    }
  };

  /** Keeps this result as it is now, and opens the share window on it. */
  const makeReport = () => {
    if (!mine || !snapshot) return;
    const filler = fillers.find((f) => f.after.n > 0);
    const r = createPageReport(deal.id, deal.name, {
      vendor: mine,
      n: sum.n,
      vendors: chosen,
      none: sum.none,
      noneWhy,
      buyers,
      kinds,
      versus: versus ?? undefined,
      versions,
      readAt: snapshot.createdAt,
      pages: rowsOf(snapshot).map(({ vendor, url }) => ({ vendor, url })),
      brief: { buyer: deal.buyer, need: deal.need, budget: deal.budget, statusQuo: deal.statusQuo },
      edit: editForReport(edited),
      filler: filler && { before: filler.before, after: filler.after, call: filler.call },
      ...method(runs),
    });
    nav(`/reports/${r.id}?share=1`);
  };

  const top = buyers[0]?.blocked.k ? buyers[0] : null;
  const need = top?.needs[0];
  const names = deal.vendors.filter((v) => v.name).map((v) => v.name);
  const chosen = names.map((name) => ({ name, chosen: sum.wins.get(name) ?? 0 }));
  const noneWhy = sum.topWhy === 'no_eligible_vendor' && deal.vendors.length === 1 ? 'a buyer blocked your page' : sum.topWhy ? (WHY[sum.topWhy] ?? sum.topWhy) : undefined;
  const stopping = buyers.filter((b) => b.blocked.n && b.blocked.k / b.blocked.n >= 0.5);
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'result';
  const setTab = (t: Tab) => setParams(t === 'result' ? {} : { tab: t }, { replace: true });
  const unread = snapshot && !stale ? rowsOf(snapshot).filter((p) => !readable(p)) : [];
  const toFull = Math.max(0, FULL_RUNS - sum.n);
  const changedNames = changed.map((r) => ROLE[r]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const changedAny = Object.keys(panel).length > 0;
  const comments = team && shared ? team.comments.filter((c) => c.dealId === deal.id) : [];
  const commentOn = (a: CommentAbout) => {
    setAbout(a);
    requestAnimationFrame(() => document.getElementById('comment-body')?.focus());
  };
  const whose = shared ? 'Your team' : 'You';
  const spinner = <Loader2 className="h-5 w-5 animate-spin" aria-hidden />;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[14px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Page tests</Link> <span aria-hidden>/</span> {deal.name}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[36px] font-extrabold leading-tight text-ember-900">{deal.name}</h1>
          {!(reviewing && canRun) && <p className="mt-1 max-w-2xl text-[15px] text-sand-600">{deal.need || deal.buyer}</p>}
          <SharedLine deal={deal} />
        </div>
        {!(reviewing && canRun) && (
          <div className="flex flex-wrap gap-2">
            <Link to={`/deals/${deal.id}/edit`} className={HEAD_BTN}>
              <Pencil className="h-4 w-4" /> Edit the deal
            </Link>
            {sum.n > 0 && !dated && !busy && <button type="button" className={HEAD_BTN} onClick={makeReport}><Link2 className="h-4 w-4" aria-hidden /> {team ? 'Share a link' : 'Share'}</button>}
            {!busy && team?.plan === 'team' && <ShareWithTeam deal={saved} className={HEAD_BTN} />}
          </div>
        )}
      </div>

      {locked ? (
        <section className="mt-8 rounded-[3px] border border-canary-400 bg-canary-50 p-6">
          <h2 className="text-[19px] font-bold text-sand-900">{session ? 'Running a test needs a trial or a paid plan' : 'Create your account to test this page'}</h2>
          <p className="mt-2 max-w-prose text-[15px] text-sand-800">
            {account?.trialExpired
              ? 'Your trial has ended, so your brief is saved but runs are paused. Choose a plan to pick up where you left off.'
              : 'Your brief is saved. In each run, five AI buyers read the pages. You see who says no, and the sentence behind it.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <Link to="/settings/billing" className="press inline-flex h-10 items-center rounded-[3px] bg-ember-700 px-4 text-[14px] font-semibold text-white hover:bg-ember-800">
                Choose a plan
              </Link>
            ) : (
              <>
                <Link to="/start?plan=pmm" className="press inline-flex h-10 items-center rounded-[3px] bg-ember-700 px-4 text-[14px] font-semibold text-white hover:bg-ember-800">
                  Create your account
                </Link>
                <Link to={`/signin?next=/deals/${deal.id}`} className="press inline-flex h-10 items-center rounded-[3px] border border-ember-700 bg-white px-4 text-[14px] font-semibold text-ember-700 hover:bg-ember-50">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </section>
      ) : (
        <>
          {paused && (
            <Notice>
              {account?.trialExpired ? 'Your trial has ended' : 'Your plan has ended'}, so no new runs can start. Your results stay here, and you can still share them. <Link to="/settings/billing" className="font-semibold underline underline-offset-4">Choose a plan</Link> to ask the buyers again.
            </Notice>
          )}
          {shared && !canRun && (
            <Notice>
              {!team ? (
                'Foil cannot reach your team right now. What you change here is kept in this browser and goes out later.'
              ) : team.me === team.owner ? (
                <>Shared tests are paused, because your Team plan has ended. Everyone can still read, edit and comment. <Link to="/settings/billing" className="font-semibold underline underline-offset-4">Renew the plan</Link> to run tests again.</>
              ) : (
                'Shared tests are paused, because your team’s plan has ended. You can still read, edit and comment. The team owner can renew it.'
              )}
            </Notice>
          )}
          {err && <Notice tone="error">{err}</Notice>}
          {loadErr && (
            <Notice tone="error">
              Could not load this test’s runs. <button type="button" className="font-semibold underline underline-offset-4" onClick={() => void load()}>Try again</button>
            </Notice>
          )}
          {note && <Notice>{note}</Notice>}
          {missingUrls.length > 0 && (
            <Notice>
              <Link to={`/deals/${deal.id}/edit`} className="font-semibold underline underline-offset-4">Add a page address</Link> for {missingUrls.map((v) => v.name).join(', ')} first.
            </Notice>
          )}
          {unread.length > 0 && !busy && (
            <Notice>
              Foil could not read {unread.map((p) => p.url.replace(/^https?:\/\//, '')).join(', ')}. {unread.length === 1 && reason(unread[0]) ? `${reason(unread[0])} ` : ''}The buyers judge {unread.length === 1 ? 'that page' : 'those pages'} as empty. <Link to={`/deals/${deal.id}/edit`} className="font-semibold underline underline-offset-4">Change the address</Link>
            </Notice>
          )}

          {canRun && left !== null && !busy && (left < QUICK_RUNS ? (
            <Notice>
              {left === 0 ? `${whose} ${shared ? 'has' : 'have'} used all ${limit.toLocaleString('en-US')} runs this month.` : `${whose} ${shared ? 'has' : 'have'} ${left} ${left === 1 ? 'run' : 'runs'} left this month.`} The count starts again on the 1st. You are never charged extra.
            </Notice>
          ) : (
            <p className="mt-3 text-[14.5px] text-sand-600">{spent?.toLocaleString('en-US')} of {limit.toLocaleString('en-US')} runs used this month{shared ? ' by your team' : ''}.</p>
          ))}

          {reading && (
            <p role="status" className="mt-6 flex items-center gap-3 border border-ember-200 bg-white p-5 text-[16px] text-sand-900 shadow-card">
              {spinner} Reading the pages and saving a copy
            </p>
          )}

          {progress && (
            <section aria-label="Test in progress" className="mt-6 border border-ember-200 bg-white p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div role="status">
                  <p className="text-[17px] font-semibold text-sand-900">{progress.by ? `${team?.members.find((m) => m.id === progress.by)?.name ?? 'Your team'} asked the buyers.` : 'The buyers are reading.'} Run {Math.min(progress.done + 1, progress.of)} of {progress.of}</p>
                  <p className="mt-0.5 text-[15px] text-sand-700">
                    About 20 seconds each. {progress.away ? `You can close this page. Foil carries on${progress.email ? ', and emails you when it is done' : ''}.` : 'Keep this page open. Finished runs are saved.'}
                  </p>
                </div>
                <Button ref={stopBtn} icon={<Square className="h-4 w-4" />} onClick={runner.stop}>Stop</Button>
              </div>
              <div className="mt-4 h-2 overflow-hidden bg-ember-100">
                <div className="h-full bg-ember-600 transition-[width] duration-500" style={{ width: `${pctOf(progress.done, progress.of)}%` }} />
              </div>
            </section>
          )}

          {reviewing && !busy && (
            <BriefReview
              deal={deal}
              busy={!data || !canRun}
              onChange={(f) => reviewDraft(deal.id, f)}
              onRun={(f) => {
                // From here on, edits set older results aside like any other brief.
                reviewDraft(deal.id, { ...f, drafted: false });
                void ask(QUICK_RUNS, { ...deal, ...f });
              }}
            />
          )}

          {!reviewing && sum.n === 0 && !busy && (
            <section className="mt-6 border border-ember-200 bg-white p-5 shadow-card sm:p-6">
              <h2 id="start-title" tabIndex={-1} className="font-display text-[28px] font-extrabold leading-tight text-ember-900 focus-visible:ring-0 focus-visible:ring-offset-0">
                {prevRuns.length ? 'New copy saved. Ask the buyers again.' : 'Ready to ask the buyers'}
              </h2>
              <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-sand-800">
                {oldBriefRuns > 0 && `The brief changed after ${oldBriefRuns} ${oldBriefRuns === 1 ? 'run' : 'runs'}, so that result no longer applies. `}
                {prevRuns.length > 0 && `You will see each answer next to the ${prevRuns.length} ${prevRuns.length === 1 ? 'run' : 'runs'} on the earlier copy. `}
                Start with a quick read: {QUICK_RUNS} runs, about 20 seconds each. It shows who is likely to say no.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                <button type="button" className={ACTION} disabled={blocked} onClick={() => void ask(QUICK_RUNS)}>Ask the buyers</button>
                <button type="button" className={cx(LINK, 'py-2 text-[15px] disabled:opacity-60')} disabled={blocked} onClick={() => void ask(FULL_RUNS)}>
                  Go straight to the full test: {FULL_RUNS} runs, {minutes(FULL_RUNS)}
                </button>
              </div>
            </section>
          )}

          {sum.n > 0 && mine && !reviewing && (
            <div className="mt-6">
              <Tabs<Tab>
                value={tab}
                onChange={setTab}
                layoutId="live-tabs"
                tabs={[
                  { value: 'result', label: 'Result' },
                  { value: 'evidence', label: 'Evidence' },
                  { value: 'deal', label: 'The deal' },
                ]}
              />
            </div>
          )}

          {sum.n > 0 && mine && tab === 'evidence' && snapshot && (
            <div className="mt-6">
              <Evidence runs={runs} readAt={snapshot.createdAt} asked={asked} vendors={names} edits={[...edits, ...fillers].filter((e) => e.after.n > 0)} runsOn={(id) => runsOf(data?.runs ?? [], id, deal)} first={top?.id ?? SEATS[0]} />
            </div>
          )}

          {sum.n > 0 && tab === 'deal' && (
            <div className="mt-6"><TheDeal deal={deal} asked={askedIn(deal)} /></div>
          )}

          {sum.n > 0 && mine && tab === 'result' && (
            <div className="mt-6">
              <PageResult
                vendor={mine}
                n={sum.n}
                vendors={chosen}
                none={sum.none}
                noneWhy={noneWhy}
                buyers={buyers}
                kinds={kinds}
                early={isEarly(sum.n)}
                versus={versus ?? undefined}
                versions={versions}
                aside={dated ? (
                  <>
                    <span className="font-semibold">These answers are from before a change to {changedNames || 'your buyers'}.</span>{' '}
                    <a href="#again-title" className={cx(LINK, 'whitespace-nowrap')} onClick={(e) => { e.preventDefault(); document.getElementById('again-title')?.focus(); }}>Ask them again</a>
                  </>
                ) : edited && edited.after.n > 0 && (
                  <>
                    <span className="font-semibold">Your unpublished edit:</span> {theBuyer(edited.edit.owner)} blocks in {kOfN(edited.after)}, was {kOfN(edited.before)}. <CallTag call={edited.call} className="text-[14.5px]" />{' '}
                    <a href="#edit-title" className={cx(LINK, 'whitespace-nowrap')} onClick={(e) => { e.preventDefault(); document.getElementById('edit-title')?.focus(); }}>See before and after</a>
                  </>
                )}
                meta={snapshot ? `Pages read ${relativeTime(snapshot.createdAt)}` : undefined}
                evidence={(b, x) => {
                  const said = comments.filter((c) => !c.resolvedAt && c.about?.buyer === b && c.about.need === x.id);
                  const link = cx(LINK, '-my-1.5 inline-block py-1.5');
                  const on = <span className="sr-only"> on “{x.text}”</span>;
                  return (
                    <span className="flex flex-wrap gap-x-5 gap-y-2">
                      <Link to={`?tab=evidence&buyer=${b}&need=${x.id}`} className={link}>{x.blocked.n === 1 ? 'See the full answer' : `See all ${x.blocked.n} answers`}{on}</Link>
                      {shared && team && (
                        <>
                          {said.length > 0 && <button type="button" className={link} onClick={() => goToComment(said[0].id)}>{said.length === 1 ? 'Read 1 comment' : `Read ${said.length} comments`}{on}</button>}
                          <button type="button" className={link} onClick={() => commentOn({ buyer: b, need: x.id, text: x.text, k: x.blocked.k, n: x.blocked.n })}>Comment{on}</button>
                        </>
                      )}
                    </span>
                  );
                }}
                how={
                  <Method
                    deal={deal}
                    runs={runs}
                    copy={snapshot}
                    top={top && need ? { buyer: top, need } : null}
                    filler={fillers[0] ?? null}
                    disabled={blocked || dated}
                    onFiller={checkBuyers}
                    onMore={(t, more) => void go(deal, inTurns({ id: snapshot!.id, n: more.before }, { id: t.id, n: more.after }), 'filler-title')}
                    everything={{ runs: data?.runs ?? [], copies: data?.snapshots ?? [] }}
                  />
                }
              >
                {dated ? (
                  <>
                    <h3 id="again-title" tabIndex={-1} className="scroll-mt-24 text-[18px] font-bold text-sand-900 focus:outline-none">Ask your changed buyers</h3>
                    <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
                      {changedNames ? `${changedNames} changed after these answers.` : 'The buyers changed after these answers.'} Ask again, and you will see each answer before and after. {QUICK_RUNS} runs, about 20 seconds each.
                    </p>
                    <button type="button" className={cx(ACTION, 'mt-4')} disabled={blocked} onClick={() => void ask(QUICK_RUNS)}>Ask the buyers again</button>
                  </>
                ) : top && need && snapshot ? (
                  <EditPanel
                    key={snapshot.id}
                    deal={deal}
                    copy={snapshot}
                    buyers={buyers}
                    disabled={blocked || (left !== null && left < 1)}
                    primary={!edited}
                    left={left}
                    onSave={(e) => noteEdit(deal.id, e)}
                    onTest={testEdit}
                    onUsed={setUsed}
                  />
                ) : (
                  <>
                    <h3 className="text-[18px] font-bold text-sand-900">What to change first</h3>
                    <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">Nobody blocks your page on these needs. Add a harder need, or a competitor’s page, to push it further.</p>
                  </>
                )}

                {edited && (
                  <BeforeAfter
                    tests={edits}
                    shown={edited}
                    onShow={(id) => { setShown(id); requestAnimationFrame(() => document.getElementById('edit-title')?.focus()); }}
                    disabled={blocked}
                    progress={busy}
                    onMore={(t, more) => void go(deal, inTurns({ id: snapshot!.id, n: more.before }, { id: t.id, n: more.after }), 'edit-title')}
                    onPublished={() => void readAgain()}
                    how={<p>Foil calls it a clear change when luck alone would do this less than 1 time in 20 after a full test, and less than 1 time in 100 before that (Fisher’s exact test). Only this paragraph differs between the two copies.</p>}
                  />
                )}

                {!busy && !dated && (
                  <div className={cx(top && need && 'mt-8 border-t border-ember-200 pt-6', !(top && need) && 'mt-6')}>
                    <h3 className="text-[18px] font-bold text-sand-900">{toFull > 0 ? (isEarly(sum.n) ? 'Check that this result is not luck' : 'Finish the full test') : 'Published a change?'}</h3>
                    <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
                      {toFull > 0
                        ? `The full test adds ${toFull} more ${toFull === 1 ? 'run' : 'runs'} on your published page, ${minutes(toFull)}. That uses ${toFull} of your monthly runs.`
                        : 'Read the pages again, then ask the buyers. You will see each answer before and after.'}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                      {toFull > 0 ? (
                        <button type="button" className={top && need ? ACTION_QUIET : ACTION} disabled={blocked} onClick={() => void ask(toFull)}>Run the full test</button>
                      ) : (
                        <button type="button" className={top && need ? ACTION_QUIET : ACTION} disabled={blocked} onClick={() => void readAgain()}><RefreshCw className="h-5 w-5" aria-hidden /> Read the pages again</button>
                      )}
                      {toFull > 0 && (
                        <button type="button" className={cx(LINK, 'py-2 text-[15px] disabled:opacity-60')} disabled={blocked} onClick={() => void readAgain()}>I published a change. Read the pages again</button>
                      )}
                    </div>
                    <div className="mt-5 flex flex-wrap items-center gap-2 text-[15px] text-sand-800">
                      <label htmlFor="run-n">Or add</label>
                      <select id="run-n" className="input h-10 w-20" value={extra} onChange={(e) => setExtra(Number(e.target.value))}>
                        {[1, 5, 10, 20].map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                      <span>more {extra === 1 ? 'run' : 'runs'}</span>
                      <Button disabled={blocked} onClick={() => void ask(extra)}>Add runs</Button>
                    </div>
                  </div>
                )}
              </PageResult>
              {!busy && !dated && (
                <section aria-labelledby="further-title" className="mt-8">
                  <h2 id="further-title" className="text-[19px] font-bold text-sand-900">Go further with this result</h2>
                  <ul className="mt-3 divide-y divide-ember-100 border border-ember-200 bg-white">
                    {toFull === 0 && (
                      <Idea title={team ? 'Show it to someone outside your team' : 'Show it to your team'} action={<button type="button" className={cx(LINK, 'min-h-11')} onClick={makeReport}>Make a report to share</button>}>
                        A report keeps this result as it is today. Send it as a link that opens without an account, or as a PDF.
                      </Idea>
                    )}
                    {stopping.length > 1 && !isEarly(sum.n) && (
                      <Idea title={`${stopping.length} buyers block in at least half the runs`} action={<Link to={`/positioning/new?company=${encodeURIComponent(mine)}`} className={cx(LINK, 'py-2')}>Check your positioning</Link>}>
                        When several buyers say no, the page may not make clear who it is for and why you. Write that down in one statement, and the same five buyers will react to it.
                      </Idea>
                    )}
                    <Idea
                      title={changedAny ? 'Heard a different no from a real buyer?' : `Is your real ${REAL[top?.id ?? 'security_legal'] ?? 'buyer'} tougher than this?`}
                      action={
                        <>
                          <Link to={`/buyers?edit=${top?.id ?? 'security_legal'}&from=${deal.id}`} className={cx(LINK, 'py-2')}>Change this buyer</Link>
                          <Link to={`/buyers?objection=1&from=${deal.id}`} className={cx(LINK, 'py-2')}>Add an objection from a lost deal</Link>
                        </>
                      }
                    >
                      {changedAny ? 'Add it, or change a buyer, and ask again. Every page test uses the same five buyers, so you only do this once.' : 'These buyers are a starting point. Tell Foil who you really sell to and what makes them say no, then ask again.'}
                    </Idea>
                    {toFull === 0 && names.length === 1 && (
                      <Idea title="See how a rival’s page does with the same buyers" action={<Link to={`/deals/${deal.id}/edit`} className={cx(LINK, 'py-2')}>Add a competitor</Link>}>
                        Add a competitor’s page to compare. That changes the test, so the buyers start again and this result is set aside.
                      </Idea>
                    )}
                  </ul>
                </section>
              )}

              {sum.blockers.some((b) => b.vendor !== mine) && (
                <section aria-labelledby="rivals-title" className="mt-10">
                  <h2 id="rivals-title" className="text-[19px] font-bold text-sand-900">Who blocks the other vendors</h2>
                  <ul className="mt-3 divide-y divide-ember-100 border border-ember-200 bg-white">
                    {sum.blockers.filter((b) => b.vendor !== mine).map((b) => {
                      const ev = blockingEvidence(runs, b.vendor, b.requirement, b.owner);
                      return (
                        <li key={`${b.vendor}-${b.requirement}-${b.owner}`} className="grid gap-1 px-5 py-4 sm:px-6 md:grid-cols-[minmax(0,260px)_1fr] md:gap-8">
                          <p className="text-[15px] text-sand-900">
                            <b className="font-semibold">{b.vendor}</b>
                            <span className="block text-sand-700">{ROLE[b.owner] ?? b.owner} blocks in {b.count} of {sum.n}</span>
                          </p>
                          <div className="max-w-[65ch] text-[15px] leading-relaxed text-sand-800">
                            <p>{asked.find((r) => r.id === b.requirement)?.text ?? b.requirement}</p>
                            {ev.quote ? <q className="mt-1 block text-sand-700">{ev.quote.text}</q> : <p className="mt-1 text-sand-600">No sentence on the page was quoted.</p>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}

          {shared && (data || loadErr) && (sum.n === 0 || tab === 'result') && (
            <Comments key={deal.id} deal={deal} about={about} onAbout={setAbout} open={Number(params.get('comment')) || null} />
          )}
        </>
      )}
    </div>
  );
}

/** Something to try next. Quiet on purpose: the next step on this screen is inside the result. */
function Idea({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1 px-5 py-4 sm:px-6">
      <div className="min-w-0 flex-1 basis-[320px]">
        <h3 className="text-[16.5px] font-bold text-sand-900">{title}</h3>
        <p className="mt-0.5 max-w-[65ch] text-[15.5px] leading-relaxed text-sand-700">{children}</p>
      </div>
      <div className="flex flex-wrap gap-x-6 text-[15px]">{action}</div>
    </li>
  );
}

function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'error'; children: ReactNode }) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={cx('mt-4 flex items-start gap-3 border-l-4 px-4 py-3 text-[15.5px] leading-relaxed', tone === 'error' ? 'border-red-500 bg-red-50 text-red-700' : 'border-canary-400 bg-canary-50 text-sand-900')}>
      <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}
