import { AlertTriangle, Loader2, Pencil, Play, RefreshCw, Square } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageResult } from '../components/result/PageResult';
import { Button, cx } from '../components/ui';
import { ROLE } from '../data/committee';
import { api, supabase, useCloud } from '../lib/cloud';
import { relativeTime } from '../logic/format';
import { blockingEvidence, buyersFor, runsOf, summarise, type Run } from '../logic/pageTest';
import { pagesChanged } from '../logic/brief';
import type { DraftDeal } from '../store/deals';

interface Snapshot {
  id: string;
  createdAt: string;
  vendors: { name: string; pages: { url: string; chars: number; error?: string }[] }[];
}

const WHY: Record<string, string> = {
  majority: 'a majority backed one vendor',
  no_eligible_vendor: 'every vendor was blocked by at least one buyer',
  no_majority: 'no vendor won a majority',
  economic_buyer_veto: 'the economic buyer vetoed',
};

const pctOf = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function LiveDeal({ deal }: { deal: DraftDeal }) {
  const { ready, session, account } = useCloud();
  const [data, setData] = useState<{ snapshots: Snapshot[]; runs: Run[] } | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [freezing, setFreezing] = useState(false);
  const [pages, setPages] = useState<{ vendor: string; url: string; chars: number; error: string | null }[] | null>(null);
  const [target, setTarget] = useState(10);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stopRef = useRef(false);
  const canRun = !!account && account.effective !== 'free';

  const load = useCallback(async () => {
    if (!account) return;
    const { data: d, error } = await supabase.rpc('saas_foil_runs', { p_deal: deal.id });
    if (error) setLoadErr('Could not load past runs. Refresh to try again.');
    else setData(d as { snapshots: Snapshot[]; runs: Run[] });
  }, [account, deal.id]);
  useEffect(() => {
    void load();
  }, [load]);

  const snapshot = data?.snapshots.at(-1) ?? null;
  const previous = data && data.snapshots.length > 1 ? data.snapshots.at(-2)! : null;
  const runs = useMemo(() => (data && snapshot ? runsOf(data.runs, snapshot.id, deal.updatedAt) : []), [data, snapshot, deal.updatedAt]);
  const prevRuns = useMemo(() => (data && previous ? runsOf(data.runs, previous.id, deal.updatedAt) : []), [data, previous, deal.updatedAt]);
  const sum = useMemo(() => summarise(runs), [runs]);
  const mine = deal.vendors[0]?.name;
  const buyers = useMemo(() => (mine ? buyersFor(runs, mine, deal.requirements, prevRuns) : []), [runs, prevRuns, mine, deal.requirements]);
  const kinds = useMemo(() => Object.fromEntries(deal.requirements.map((r) => [r.id, r.kind])), [deal.requirements]);
  const oldBriefRuns = data && snapshot ? data.runs.filter((r) => r.snapshotId === snapshot.id).length - runs.length : 0;
  const stale = !!snapshot && pagesChanged(deal.vendors, snapshot.vendors);
  const missingUrls = deal.vendors.filter((v) => v.name && !v.url.trim());

  const freeze = async () => {
    setErr(null);
    setFreezing(true);
    try {
      const r = await api<{ snapshotId: string; pages: { vendor: string; url: string; chars: number; error: string | null }[] }>('/api/runs/freeze', {
        dealId: deal.id,
        vendors: deal.vendors,
      });
      setPages(r.pages);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not read the pages.');
    } finally {
      setFreezing(false);
    }
  };

  const run = async () => {
    if (!snapshot) return;
    setErr(null);
    stopRef.current = false;
    setProgress({ done: 0, of: target });
    const brief = { buyer: deal.buyer, need: deal.need, budget: deal.budget, statusQuo: deal.statusQuo, requirements: deal.requirements };
    for (let i = 0; i < target; i++) {
      if (stopRef.current) break;
      try {
        await api('/api/runs/run', { dealId: deal.id, snapshotId: snapshot.id, brief });
        setProgress({ done: i + 1, of: target });
        if ((i + 1) % 2 === 0 || i + 1 === target) await load();
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'A run failed.');
        break;
      }
    }
    await load();
    setProgress(null);
  };

  if (!ready) return null;

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-8">
      <p className="text-[13px] text-sand-600">
        <Link to="/deals" className="hover:text-ember-700">Page tests</Link> <span aria-hidden>/</span> {deal.name}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h1 className="min-w-0 break-words font-display text-[36px] font-extrabold leading-tight text-ember-900">{deal.name}</h1>
        <Link to={`/deals/${deal.id}/edit`} className="press inline-flex h-10 items-center gap-2 rounded-[3px] border border-ember-700 bg-white px-4 text-[14px] font-semibold text-ember-700 hover:bg-ember-50">
          <Pencil className="h-4 w-4" /> Edit brief
        </Link>
      </div>
      <p className="mt-1 max-w-2xl text-[15px] text-sand-600">{deal.need || deal.buyer}</p>

      {!canRun ? (
        <section className="mt-8 rounded-[3px] border border-canary-400 bg-canary-50 p-6">
          <h2 className="text-[19px] font-bold text-sand-900">{session ? 'Running a test needs a trial or a paid plan' : 'Create your account to test this page'}</h2>
          <p className="mt-2 max-w-prose text-[14.5px] text-sand-800">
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
          {/* Step 1: freeze */}
          <section className="mt-8 rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[19px] font-bold text-sand-900">Step 1. Read the pages</h2>
                <p className="mt-1 max-w-prose text-[14px] text-sand-700">
                  {snapshot
                    ? `Read ${relativeTime(snapshot.createdAt)}. Every run judges this copy. To test a change, publish it, then read the pages again.`
                    : 'Foil keeps a copy, so every run judges the same words.'}
                </p>
              </div>
              <Button icon={freezing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} disabled={freezing || !!progress || missingUrls.length > 0} onClick={freeze}>
                {freezing ? 'Reading pages…' : snapshot ? 'Read the pages again' : 'Read the pages'}
              </Button>
            </div>
            {missingUrls.length > 0 && (
              <p className="mt-3 text-[14px] text-amber-800">
                <Link to={`/deals/${deal.id}/edit`} className="font-semibold underline underline-offset-4">Add a page address</Link> for {missingUrls.map((v) => v.name).join(', ')} first.
              </p>
            )}
            {stale && !freezing && <p role="status" className="mt-3 text-[14px] font-semibold text-amber-800">You changed the pages in your brief. Read them again before you ask the buyers.</p>}
            <ul className="mt-4 divide-y divide-ember-100 text-[13.5px]">
              {(pages ?? snapshot?.vendors.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, chars: p.chars, error: p.error ?? null }))) ?? deal.vendors.map((v) => ({ vendor: v.name, url: v.url, chars: -1, error: null }))).map((p) => (
                <li key={`${p.vendor}-${p.url}`} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <span>
                    <b className="font-semibold text-sand-900">{p.vendor}</b> <span className="break-all text-sand-600">{p.url || 'no address yet'}</span>
                  </span>
                  <span className={cx('typed text-[12px]', p.error || p.chars === 0 ? 'text-red-600' : 'text-sand-500')}>
                    {p.chars < 0 ? 'not read yet' : p.error ? `couldn’t read: ${p.error}` : `${p.chars.toLocaleString()} characters`}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Step 2: run */}
          <section className="mt-4 rounded-[3px] border border-ember-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-[19px] font-bold text-sand-900">Step 2. Ask the five buyers</h2>
                <p className="mt-1 max-w-prose text-[14px] text-sand-700">
                  Each run takes about 20 seconds. Keep this tab open. Answers vary from run to run, so use 10 or more. Each run counts once against your monthly allowance.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="run-n" className="sr-only">Runs</label>
                <select id="run-n" className="input h-10 w-24" value={target} disabled={!!progress} onChange={(e) => setTarget(Number(e.target.value))}>
                  {[5, 10, 20].map((n) => (
                    <option key={n} value={n}>{n} runs</option>
                  ))}
                </select>
                {progress ? (
                  <Button icon={<Square className="h-4 w-4" />} onClick={() => (stopRef.current = true)}>
                    Stop
                  </Button>
                ) : (
                  <Button variant="primary" icon={<Play className="h-4 w-4" />} disabled={!snapshot || freezing || stale} onClick={run}>
                    Ask the buyers
                  </Button>
                )}
              </div>
            </div>
            {progress && (
              <div className="mt-4" role="status" aria-live="polite">
                <div className="flex justify-between text-[13px] text-sand-700">
                  <span>Run {Math.min(progress.done + 1, progress.of)} of {progress.of} in progress, about 20 seconds each</span>
                  <span className="typed">{progress.done} done</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand-200">
                  <div className="h-full rounded-full bg-ember-500 transition-[width] duration-500" style={{ width: `${pctOf(progress.done, progress.of)}%` }} />
                </div>
              </div>
            )}
          </section>

          {(err || loadErr) && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-[2px] bg-red-50 px-3 py-2.5 text-[13.5px] text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {err ?? loadErr}
            </p>
          )}

          {sum.n > 0 && mine && (
            <div className="mt-8">
              <PageResult
                vendor={mine}
                n={sum.n}
                vendors={deal.vendors.filter((v) => v.name).map((v) => ({ name: v.name, chosen: sum.wins.get(v.name) ?? 0 }))}
                none={sum.none}
                noneWhy={sum.topWhy ? (WHY[sum.topWhy] ?? sum.topWhy) : undefined}
                buyers={buyers}
                kinds={kinds}
                meta={snapshot ? `Pages read ${relativeTime(snapshot.createdAt)}` : undefined}
              >
                <h3 className="text-[18px] font-bold text-sand-900">What to do next</h3>
                <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
                  {buyers[0]?.blocked.k > 0
                    ? `Add one sentence that answers ${(ROLE[buyers[0].id] ?? buyers[0].id).toLowerCase()}, in words they can quote. To test a change, publish it, then read the pages again.`
                    : 'Nobody blocks your page on these needs. To test a change, publish it, then read the pages again.'}
                  {sum.n < 10 ? ` This is only ${sum.n} ${sum.n === 1 ? 'run' : 'runs'}. Do 10 or more before you trust it.` : ''}
                </p>
                <Button className="mt-4" icon={freezing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} disabled={freezing || !!progress || missingUrls.length > 0} onClick={freeze}>
                  {freezing ? 'Reading pages…' : 'Read the pages again'}
                </Button>
              </PageResult>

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
                            <p>{deal.requirements.find((r) => r.id === b.requirement)?.text ?? b.requirement}</p>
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
          {snapshot && sum.n === 0 && !progress && (
            <p className="mt-6 text-[15px] text-sand-700">
              {oldBriefRuns > 0
                ? `You changed the brief after ${oldBriefRuns} ${oldBriefRuns === 1 ? 'run' : 'runs'}, so that result no longer applies. Ask the buyers again.`
                : 'Pages read. Ask the buyers to see who says no.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}
