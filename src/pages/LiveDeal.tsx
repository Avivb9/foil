import { AlertTriangle, Loader2, Pencil, RefreshCw, Square } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { RoleKey } from '../../api/_lib/agent';
import { SEATS, STANDARD, type Panel } from '../../api/_lib/buyers';
import { BriefReview } from '../components/deals/BriefReview';
import { ACTION, ACTION_QUIET, LINK } from '../components/result/actions';
import { BeforeAfter, CallTag } from '../components/result/BeforeAfter';
import { EditPanel } from '../components/result/EditPanel';
import { PageResult } from '../components/result/PageResult';
import { Button, cx } from '../components/ui';
import { ROLE, theBuyer } from '../data/committee';
import { RUNS_PER_MONTH } from '../data/pricing';
import { api, supabase, usageThisMonth, useCloud } from '../lib/cloud';
import { briefOf, useRuns } from '../lib/useRuns';
import { relativeTime } from '../logic/format';
import { EDIT_RUNS, FULL_RUNS, QUICK_RUNS, blockingEvidence, buyersFor, earlierRuns, editTests, inTurns, isEarly, kOfN, likelyRange, method, publishedOnly, resultOn, share, summarise, versionsIn, type Run, type SavedCopy } from '../logic/pageTest';
import { pagesChanged } from '../logic/brief';
import { useApp } from '../store/app';
import { useDeals, type DraftDeal, type EditDraft } from '../store/deals';

interface PageRow {
  vendor: string;
  url: string;
  chars: number;
  error: string | null;
}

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
const pctOf = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
/** Under this, a page has too little text to judge. The server uses the same number. */
const readable = (p: PageRow) => !p.error && p.chars >= 200;
const rowsOf = (s: SavedCopy): PageRow[] => s.vendors.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, chars: p.chars, error: p.error ?? null })));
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
  const [data, setData] = useState<{ snapshots: SavedCopy[]; runs: Run[] } | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [reading, setReading] = useState(false);
  const [used, setUsed] = useState<number | null>(null);
  const [extra, setExtra] = useState(5);
  /** The edit whose before and after is on screen. The newest one unless another was picked. */
  const [shown, setShown] = useState<string | null>(null);
  const stopBtn = useRef<HTMLButtonElement>(null);
  const canRun = !!account && account.effective !== 'free';

  const load = useCallback(async () => {
    if (!account) return;
    const { data: d, error } = await supabase.rpc('saas_foil_runs', { p_deal: deal.id });
    setLoadErr(!!error);
    if (!error) setData(d as { snapshots: SavedCopy[]; runs: Run[] });
  }, [account, deal.id]);
  const runner = useRuns(deal.id, canRun, async (n) => {
    if (n !== undefined) setUsed(n);
    await load();
  });
  const { progress, note, err, setNote, setErr } = runner;
  const busy = reading || !!progress;
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (account) usageThisMonth().then(setUsed).catch(() => setUsed(null));
  }, [account]);
  const running = !!progress;
  useEffect(() => {
    if (running) stopBtn.current?.focus();
  }, [running]);

  const copies = useMemo(() => publishedOnly(data?.snapshots ?? []), [data]);
  const snapshot = copies.at(-1) ?? null;
  const { runs, asked, previous, versus, dated } = useMemo(() => resultOn(data?.runs ?? [], copies, deal), [data, copies, deal]);
  const prevRuns = useMemo(() => (data ? earlierRuns(data.runs, copies, deal) : []), [data, copies, deal]);
  const edits = useMemo(() => (data && snapshot ? editTests(data.snapshots, data.runs, snapshot, deal) : []), [data, snapshot, deal]);
  const edited = edits.find((e) => e.id === shown) ?? edits.find((e) => e.after.n > 0) ?? null;
  const sum = useMemo(() => summarise(runs), [runs]);
  const how = useMemo(() => method(runs), [runs]);
  const mine = deal.vendors[0]?.name;
  const buyers = useMemo(() => (mine ? buyersFor(runs, mine, asked, previous) : []), [runs, previous, mine, asked]);
  // The list of tests shows the latest answer, so keep it with the test.
  const noteResult = useDeals((s) => s.noteResult);
  const loaded = !!data;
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
  const limit = RUNS_PER_MONTH[account?.effective ?? 'free'] ?? 0;
  const left = used === null ? null : Math.max(0, limit - used);
  const blocked = busy || !data || missingUrls.length > 0 || left === 0;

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

  if (!ready) return null;

  const top = buyers[0]?.blocked.k ? buyers[0] : null;
  const need = top?.needs[0];
  const unread = snapshot && !stale ? rowsOf(snapshot).filter((p) => !readable(p)) : [];
  const toFull = Math.max(0, FULL_RUNS - sum.n);
  const changedNames = changed.map((r) => ROLE[r]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  const changedAny = Object.keys(panel).length > 0;
  const spinner = <Loader2 className="h-5 w-5 animate-spin" aria-hidden />;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[14px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Page tests</Link> <span aria-hidden>/</span> {deal.name}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h1 className="min-w-0 break-words font-display text-[36px] font-extrabold leading-tight text-ember-900">{deal.name}</h1>
        {!(reviewing && canRun) && (
          <Link to={`/deals/${deal.id}/edit`} className="press inline-flex h-10 items-center gap-2 rounded-[3px] border border-ember-700 bg-white px-4 text-[14px] font-semibold text-ember-700 hover:bg-ember-50">
            <Pencil className="h-4 w-4" /> Edit brief
          </Link>
        )}
      </div>
      {!(reviewing && canRun) && <p className="mt-1 max-w-2xl text-[15px] text-sand-600">{deal.need || deal.buyer}</p>}

      {!canRun ? (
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

          {left !== null && !busy && (left < QUICK_RUNS ? (
            <Notice>
              {left === 0 ? `You have used all ${limit} runs this month.` : `You have ${left} ${left === 1 ? 'run' : 'runs'} left this month.`} The count starts again on the 1st. You are never charged extra.
            </Notice>
          ) : (
            <p className="mt-3 text-[14.5px] text-sand-600">{used} of {limit} runs used this month.</p>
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
                  <p className="text-[17px] font-semibold text-sand-900">The buyers are reading. Run {Math.min(progress.done + 1, progress.of)} of {progress.of}</p>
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
              busy={!data}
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
                {oldBriefRuns > 0 && `You changed the brief after ${oldBriefRuns} ${oldBriefRuns === 1 ? 'run' : 'runs'}, so that result no longer applies. `}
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

          {sum.n > 0 && mine && (
            <div className="mt-8">
              <PageResult
                vendor={mine}
                n={sum.n}
                vendors={deal.vendors.filter((v) => v.name).map((v) => ({ name: v.name, chosen: sum.wins.get(v.name) ?? 0 }))}
                none={sum.none}
                noneWhy={sum.topWhy === 'no_eligible_vendor' && deal.vendors.length === 1 ? 'a buyer blocked your page' : sum.topWhy ? (WHY[sum.topWhy] ?? sum.topWhy) : undefined}
                buyers={buyers}
                kinds={kinds}
                early={isEarly(sum.n)}
                versus={versus ?? undefined}
                versions={versions}
                aside={edited && edited.after.n > 0 && (
                  <>
                    <span className="font-semibold">Your unpublished edit:</span> {theBuyer(edited.edit.owner)} blocks in {kOfN(edited.after)}, was {kOfN(edited.before)}. <CallTag call={edited.call} className="text-[14.5px]" />{' '}
                    <a href="#edit-title" className={cx(LINK, 'whitespace-nowrap')} onClick={(e) => { e.preventDefault(); document.getElementById('edit-title')?.focus(); }}>See before and after</a>
                  </>
                )}
                meta={snapshot ? `Pages read ${relativeTime(snapshot.createdAt)}` : undefined}
                how={
                  <>
                    <ul className="list-disc space-y-2 pl-5">
                      {top && (
                        <li>
                          {ROLE[top.id] ?? top.id} blocked in {kOfN(top.blocked)} runs, which is {share(top.blocked)}%. With this many runs, the true share is likely between {likelyRange(top.blocked).lo}% and {likelyRange(top.blocked).hi}%. More runs narrow that range.
                        </li>
                      )}
                      {how.checked > 0 && <li>Foil looked up {how.checked} quotes on the saved pages and found {how.verified}. A “yes” without a real quote counts as unclear.</li>}
                      <li>
                        {Object.keys(versions).length ? `Buyers you changed: ${SEATS.filter((r) => versions[r]).map((r) => `${ROLE[r]}, version ${versionsIn(runs, r).join(' and ')}`).join('; ')}. The others are as Foil ships them.` : 'All five buyers are as Foil ships them.'} <Link to={`/buyers?from=${deal.id}`} className={LINK}>See your buyers</Link>
                      </li>
                      <li>Code works out the final decision from the buyers’ answers. The AI does not decide it.</li>
                      {how.models.length > 0 && <li>AI model: {how.models.join(', ')}.</li>}
                    </ul>
                    {snapshot && (
                      <>
                        <h3 className="mt-5 text-[16px] font-bold text-sand-900">Pages the buyers read</h3>
                        <ul className="mt-1 divide-y divide-ember-100">
                          {rowsOf(snapshot).map((p) => (
                            <li key={`${p.vendor}-${p.url}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                              <span><b className="font-semibold">{p.vendor}</b> <span className="break-all text-sand-600">{p.url}</span></span>
                              <span className={readable(p) ? 'text-sand-600' : 'font-semibold text-red-600'}>{readable(p) ? `${p.chars.toLocaleString()} characters` : 'Could not be read'}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                }
              >
                {dated ? (
                  <>
                    <h3 className="text-[18px] font-bold text-sand-900">Ask your changed buyers</h3>
                    <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
                      {changedNames ? `You changed ${changedNames} after these answers.` : 'You changed your buyers after these answers.'} Ask again, and you will see each answer before and after. {QUICK_RUNS} runs, about 20 seconds each.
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
                <section aria-labelledby="tougher-title" className="mt-6 border border-ember-200 bg-white p-5 shadow-card sm:px-6">
                  <h2 id="tougher-title" className="text-[18px] font-bold text-sand-900">{changedAny ? 'Heard a different no from a real buyer?' : `Is your ${ROLE[top?.id ?? 'security_legal'].toLowerCase()} buyer tougher than this?`}</h2>
                  <p className="mt-1 max-w-[65ch] text-[15.5px] leading-relaxed text-sand-700">
                    {changedAny ? 'Add it, or change a buyer, and ask again. Every page test uses the same five buyers, so you only do this once.' : 'These buyers are a starting point. Tell Foil who you really sell to and what makes them say no, then ask again.'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
                    <Link to={`/buyers?edit=${top?.id ?? 'security_legal'}&from=${deal.id}`} className={cx(LINK, 'py-2')}>Change this buyer</Link>
                    <Link to={`/buyers?objection=1&from=${deal.id}`} className={cx(LINK, 'py-2')}>Add an objection from a lost deal</Link>
                  </div>
                </section>
              )}
              {!busy && !dated && toFull === 0 && deal.vendors.filter((v) => v.name).length === 1 && (
                <section className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-ember-200 bg-white p-5 shadow-card sm:px-6">
                  <div>
                    <h2 className="text-[18px] font-bold text-sand-900">See how a rival’s page does with the same buyers</h2>
                    <p className="mt-1 max-w-[62ch] text-[15.5px] text-sand-700">Add a competitor’s page to compare. That changes the test, so the buyers start again and this result is set aside.</p>
                  </div>
                  <Link to={`/deals/${deal.id}/edit`} className="press inline-flex min-h-11 items-center border border-ember-700 bg-white px-4 text-[15px] font-semibold text-ember-700 hover:bg-ember-50">Add a competitor</Link>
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
        </>
      )}
    </div>
  );
}

function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'error'; children: ReactNode }) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={cx('mt-4 flex items-start gap-3 border-l-4 px-4 py-3 text-[15.5px] leading-relaxed', tone === 'error' ? 'border-red-500 bg-red-50 text-red-700' : 'border-canary-400 bg-canary-50 text-sand-900')}>
      <AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}
