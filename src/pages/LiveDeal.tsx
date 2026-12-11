import { AlertTriangle, Loader2, Play, RefreshCw, Square } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Stamp } from '../components/slip/Stamp';
import { Button, cx } from '../components/ui';
import { ROLE } from '../data/committee';
import { api, supabase, useCloud } from '../lib/cloud';
import { relativeTime } from '../logic/format';
import type { DraftDeal } from '../store/deals';

// Shapes returned by saas_foil_runs (the server stores the full run record).
type Effective = 'met' | 'not_met' | 'unclear';
interface RunReq {
  id: string;
  effective: Effective;
  quote: string | null;
  url: string | null;
  citation?: { status: string };
}
interface RunAgent {
  role: string;
  vendors: { vendor: string; fitScore: number; topConcern?: string; requirements: RunReq[] }[];
}
interface Run {
  id: number;
  snapshotId: string;
  createdAt: string;
  outcome: { result: 'win' | 'no_decision'; vendor?: string; why: string; blockers: { vendor: string; requirement: string; owner: string; effective: Effective }[]; votes: Record<string, string> };
  agents: RunAgent[];
}
interface Snapshot {
  id: string;
  createdAt: string;
  vendors: { name: string; pages: { url: string; chars: number; error?: string }[] }[];
}

const WHY: Record<string, string> = {
  majority: 'a majority backed one vendor',
  no_eligible_vendor: 'every vendor was blocked by at least one desk',
  no_majority: 'no vendor won a majority',
  economic_buyer_veto: 'the economic buyer vetoed',
};

function pctOf(n: number, d: number) {
  return d ? Math.round((n / d) * 100) : 0;
}

function summarise(runs: Run[]) {
  const n = runs.length;
  const wins = new Map<string, number>();
  let none = 0;
  const why = new Map<string, number>();
  const blockers = new Map<string, { vendor: string; requirement: string; owner: string; count: number }>();
  for (const r of runs) {
    if (r.outcome.result === 'win' && r.outcome.vendor) wins.set(r.outcome.vendor, (wins.get(r.outcome.vendor) ?? 0) + 1);
    else {
      none++;
      why.set(r.outcome.why, (why.get(r.outcome.why) ?? 0) + 1);
    }
    const seen = new Set<string>();
    for (const b of r.outcome.blockers) {
      const k = `${b.vendor}|${b.requirement}|${b.owner}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const cur = blockers.get(k) ?? { ...b, count: 0 };
      cur.count++;
      blockers.set(k, cur);
    }
  }
  const topWhy = [...why.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { n, wins, none, topWhy, blockers: [...blockers.values()].sort((a, b) => b.count - a.count) };
}

/** The verified quote a desk most often relied on, for one vendor × requirement. */
function evidenceFor(runs: Run[], vendor: string, req: string) {
  const counts: Record<Effective, number> = { met: 0, not_met: 0, unclear: 0 };
  let quote: { text: string; url: string | null } | null = null;
  for (const r of runs)
    for (const a of r.agents)
      for (const v of a.vendors)
        if (v.vendor === vendor)
          for (const q of v.requirements)
            if (q.id === req) {
              counts[q.effective]++;
              if (!quote && q.quote && q.citation?.status?.startsWith('verified')) quote = { text: q.quote, url: q.url };
            }
  const total = counts.met + counts.not_met + counts.unclear;
  return { counts, total, quote };
}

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
  const runs = useMemo(() => (data && snapshot ? data.runs.filter((r) => r.snapshotId === snapshot.id) : []), [data, snapshot]);
  const prevRuns = useMemo(() => (data && previous ? data.runs.filter((r) => r.snapshotId === previous.id) : []), [data, previous]);
  const sum = useMemo(() => summarise(runs), [runs]);
  const prevSum = useMemo(() => summarise(prevRuns), [prevRuns]);
  const mine = deal.vendors[0]?.name;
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
        <Link to="/deals" className="hover:text-ember-700">Deals</Link> <span aria-hidden>/</span> {deal.name}
      </p>
      <h1 className="display mt-2 text-[34px] font-semibold leading-tight text-ember-900">{deal.name}</h1>
      <p className="mt-1 max-w-2xl text-[15px] text-sand-600">{deal.need || deal.buyer}</p>

      {!canRun ? (
        <section className="mt-8 rounded-[3px] border border-canary-400 bg-canary-50 p-6">
          <h2 className="form-title text-[15px] text-ember-800">{session ? 'Committee runs need a paid plan or a trial' : 'Start a trial to route this deal'}</h2>
          <p className="mt-2 max-w-prose text-[14.5px] text-sand-800">
            {account?.trialExpired
              ? 'Your trial has ended, so your brief is saved but runs are paused. Choose a plan to pick up where you left off.'
              : 'Your brief is saved. Each meeting reads your vendor pages with five simulated players and shows who blocks the deal, with the quote behind each call.'}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {session ? (
              <Link to="/settings/billing" className="press inline-flex h-10 items-center rounded-[3px] bg-ember-700 px-4 text-[14px] font-semibold text-white hover:bg-ember-800">
                Choose a plan
              </Link>
            ) : (
              <>
                <Link to="/start?plan=pmm" className="press inline-flex h-10 items-center rounded-[3px] bg-ember-700 px-4 text-[14px] font-semibold text-white hover:bg-ember-800">
                  Start free trial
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
                <p className="typed text-[12px] text-ember-600">Step 1</p>
                <h2 className="form-title mt-1 text-[15px] text-ember-800">Freeze the pages</h2>
                <p className="mt-1 max-w-prose text-[14px] text-sand-700">
                  {snapshot
                    ? `Frozen ${relativeTime(snapshot.createdAt)}. Every run reads this exact text. After you edit a page, freeze again and rerun to compare.`
                    : 'Foil reads each vendor page once and keeps that copy, so every run is judged on the same words.'}
                </p>
              </div>
              <Button icon={freezing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} disabled={freezing || !!progress || missingUrls.length > 0} onClick={freeze}>
                {freezing ? 'Reading pages…' : snapshot ? 'Freeze again' : 'Freeze pages'}
              </Button>
            </div>
            {missingUrls.length > 0 && (
              <p className="mt-3 text-[13.5px] text-amber-800">Add a page address for {missingUrls.map((v) => v.name).join(', ')} in the brief first.</p>
            )}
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
                <p className="typed text-[12px] text-ember-600">Step 2</p>
                <h2 className="form-title mt-1 text-[15px] text-ember-800">Route it past the committee</h2>
                <p className="mt-1 max-w-prose text-[14px] text-sand-700">
                  One run is five desks reading the frozen pages against your brief. Models vary run to run, so read a batch, not a single run. Each run counts once against your monthly allowance.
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
                  <Button variant="primary" icon={<Play className="h-4 w-4" />} disabled={!snapshot || freezing} onClick={run}>
                    Run the committee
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

          {/* Results */}
          {sum.n > 0 && (
            <section className="mt-8">
              <div className="grid gap-6 rounded-[3px] border-2 border-ember-700 bg-white p-6 md:grid-cols-[auto_1fr] md:items-center">
                <Stamp
                  verdict={sum.none >= sum.n / 2 ? 'no-decision' : mine && (sum.wins.get(mine) ?? 0) >= sum.n / 2 ? 'won' : 'blocked'}
                  label={sum.none >= sum.n / 2 ? 'No decision' : undefined}
                  size="md"
                />
                <div>
                  <p className="typed text-[12px] text-ember-600">{sum.n} committee {sum.n === 1 ? 'run' : 'runs'} on the latest pages</p>
                  <ul className="mt-2 space-y-1 text-[15px] text-sand-900">
                    {deal.vendors.filter((v) => v.name).map((v) => (
                      <li key={v.name}>
                        <b className="font-semibold">{v.name}</b> chosen in {pctOf(sum.wins.get(v.name) ?? 0, sum.n)}% of runs
                      </li>
                    ))}
                    <li>
                      No decision in {pctOf(sum.none, sum.n)}% of runs{sum.topWhy ? `, most often because ${WHY[sum.topWhy] ?? sum.topWhy}` : ''}.
                    </li>
                  </ul>
                  {prevSum.n > 0 && mine && (
                    <p className="mt-3 border-t border-dashed border-ember-300 pt-3 text-[13.5px] text-sand-700">
                      Before your last edit: {mine} chosen in {pctOf(prevSum.wins.get(mine) ?? 0, prevSum.n)}% of {prevSum.n} runs. Now {pctOf(sum.wins.get(mine) ?? 0, sum.n)}% of {sum.n}.
                      {sum.n < 10 ? ' Small batches swing; run 10 or more before you trust the difference.' : ''}
                    </p>
                  )}
                </div>
              </div>

              <h2 className="form-title mt-8 text-[15px] text-ember-800">Who blocks the deal, and on what</h2>
              {sum.blockers.length === 0 ? (
                <p className="mt-2 text-[14px] text-sand-700">No desk blocked any vendor in these runs.</p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-[3px] border border-ember-200 bg-white">
                  <table className="w-full min-w-[620px] text-[13.5px]">
                    <thead>
                      <tr className="border-b-2 border-ember-700 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-ember-700">
                        <th className="px-4 py-2.5">Vendor</th>
                        <th className="px-3 py-2.5">Requirement</th>
                        <th className="px-3 py-2.5">Desk</th>
                        <th className="px-3 py-2.5">Evidence on the page</th>
                        <th className="px-4 py-2.5 text-right">Blocked in</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sum.blockers.slice(0, 12).map((b) => {
                        const req = deal.requirements.find((r) => r.id === b.requirement);
                        const ev = evidenceFor(runs, b.vendor, b.requirement);
                        return (
                          <tr key={`${b.vendor}-${b.requirement}-${b.owner}`} className="border-b border-ember-100 align-top last:border-0">
                            <td className="px-4 py-3 font-semibold text-sand-900">{b.vendor}</td>
                            <td className="px-3 py-3 text-sand-800">{req?.text ?? b.requirement}</td>
                            <td className="px-3 py-3 text-sand-700">{ROLE[b.owner] ?? b.owner}</td>
                            <td className="max-w-[320px] px-3 py-3 text-sand-700">
                              {ev.quote ? (
                                <q className="text-sand-800">{ev.quote.text}</q>
                              ) : (
                                <span className="text-sand-500">No sentence on the page proves it. Desks read this as {ev.counts.not_met > ev.counts.unclear ? 'not offered' : 'unclear'}.</span>
                              )}
                            </td>
                            <td className="typed px-4 py-3 text-right text-sand-900">{pctOf(b.count, sum.n)}%</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-[13px] text-sand-600">
                The fix is usually one sentence: state the thing the blocking desk needs, on the page it reads, in words it can quote. Edit your page, then freeze again and rerun.
              </p>
            </section>
          )}
          {snapshot && sum.n === 0 && !progress && <p className="mt-6 text-[14px] text-sand-600">Pages frozen. Run the committee to see who blocks the deal.</p>}
        </>
      )}
    </div>
  );
}
