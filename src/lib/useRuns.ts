import { unsaid } from '../../api/_lib/buyers';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DraftDeal } from '../store/deals';
import { ApiError, api, supabase } from './cloud';

/** Set once supabase/foil_jobs.sql is applied. Until then the open page runs the test itself. */
export const BACKGROUND = import.meta.env.VITE_BACKGROUND_TESTS === 'on';

export interface Progress {
  done: number;
  of: number;
  /** The test carries on when the page is closed. */
  away: boolean;
  /** Foil emails the customer when a closed test ends. */
  email: boolean;
  /** The teammate who started it, or null when it was you. */
  by: string | null;
}
interface Job {
  id: string;
  status: 'running' | 'done' | 'stopped' | 'failed' | 'waiting';
  done: number;
  total: number;
  error: string | null;
  email?: boolean;
  used?: number;
  by?: string | null;
}

/** Worth one more try: no answer, or a problem on the server's side. */
const passing = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500);
const said = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const savedRuns = (done: number, of: number) => `${done} of ${of} runs finished and ${done === 1 ? 'is' : 'are'} saved.`;
export const briefOf = (d: DraftDeal) => ({ buyer: d.buyer, need: d.need, budget: d.budget, statusQuo: d.statusQuo, requirements: d.requirements, buyers: unsaid(d.buyers) });

/**
 * Runs a list of saved copies past the buyers, one run each. As a background job when that is
 * switched on, and otherwise from this page, which then has to stay open.
 * On a shared test anyone in the team can follow and stop a job, whoever started it. `me` is their id there,
 * and null on a private test.
 */
export function useRuns(dealId: string, enabled: boolean, me: string | null, onRun: (used?: number) => Promise<void>) {
  const shared = me !== null;
  const db = shared ? 'saas_foil_team_job' : 'saas_foil_job';
  const [progress, setProgress] = useState<Progress | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stopped = useRef(false);
  /** Pressed here, so the keyboard may follow. A teammate's test must not pull anyone out of what they are typing. */
  const pressed = useRef(false);
  const job = useRef<string | null>(null);
  const after = useRef(onRun);
  after.current = onRun;

  const pause = async (seconds: number) => {
    for (let t = 0; t < seconds * 4 && !stopped.current; t++) await new Promise((r) => setTimeout(r, 250));
  };

  const follow = useCallback(
    async (first: Job) => {
      job.current = first.id;
      let now = first;
      let quiet = 0;
      while (now.status === 'running' && !stopped.current) {
        const by = me && now.by && now.by !== me ? now.by : null;
        setProgress({ done: now.done, of: now.total, away: true, email: !by && !!now.email, by });
        let next: Job;
        try {
          next = await api<Job>('/api/runs/step', { jobId: first.id, dealId });
          if (next.status === 'waiting') {
            // Someone else is on this run: another tab, or the schedule after this page was closed.
            await pause(4);
            const { data, error } = await supabase.rpc(db, { p_deal: dealId });
            next = error || !data ? now : (data as Job);
          }
          quiet = 0;
        } catch (e) {
          if (passing(e) && quiet++ < 3) {
            setNote('Foil lost touch with this test for a moment. It is still running.');
            await pause(5);
            continue;
          }
          setErr(said(e, 'Foil lost touch with this test. Finished runs are saved.'));
          break;
        }
        if (next.done !== now.done) await after.current(next.used);
        now = { ...now, ...next };
        setNote(now.status === 'running' && now.error ? 'That run did not finish, and it was not counted. Foil tries it once more.' : null);
        if (now.error) await pause(20);
      }
      // Another tab or the schedule may have finished a run that this page has not shown yet.
      if (stopped.current) await after.current();
      job.current = null;
      if (now.status === 'failed') setErr(`${now.error ?? 'The test stopped early.'}${now.done ? ` ${savedRuns(now.done, now.total)}` : ''}`);
      setNote(null);
      setProgress(null);
      pressed.current = false;
    },
    [dealId, db, me],
  );

  // Leaving the page stops this page's part. Finished runs are saved, and a background job carries on.
  useEffect(() => {
    stopped.current = false;
    let open = true;
    const look = () => {
      if (job.current || document.hidden) return;
      void supabase.rpc(db, { p_deal: dealId }).then(({ data }) => {
        const j = data as Job | null;
        if (!open || j?.status !== 'running' || job.current) return;
        stopped.current = false;
        void follow(j);
      });
    };
    const on = BACKGROUND && enabled;
    if (on) look();
    // A teammate can start this test while the page is open.
    const timer = on && shared ? setInterval(look, 10_000) : undefined;
    return () => {
      open = false;
      clearInterval(timer);
      stopped.current = true;
    };
  }, [dealId, enabled, db, shared, follow]);

  const here = async (deal: DraftDeal, queue: string[]) => {
    let done = 0;
    let missed = 0;
    while (done < queue.length && !stopped.current) {
      setProgress({ done, of: queue.length, away: false, email: false, by: null });
      try {
        const r = await api<{ used: number }>('/api/runs/run', { dealId: deal.id, snapshotId: queue[done], brief: briefOf(deal) });
        missed = 0;
        done++;
        setProgress({ done, of: queue.length, away: false, email: false, by: null });
        setNote(null);
        await after.current(r.used);
      } catch (e) {
        // One hiccup should not end a 20-run test. Two in a row means something is wrong.
        if (passing(e) && missed++ === 0) {
          const wait = e instanceof ApiError && e.status === 503 ? 20 : 5;
          setNote(`That run did not finish, and it was not counted. Foil tries it once more in ${wait} seconds.`);
          await pause(wait);
          continue;
        }
        setErr(`${said(e, 'A run failed. Try again.')}${done ? ` ${savedRuns(done, queue.length)}` : ''}`);
        await after.current();
        break;
      }
    }
    setNote(null);
    setProgress(null);
    pressed.current = false;
  };

  return {
    progress,
    note,
    err,
    setNote,
    setErr,
    /** True once Stop was pressed or the page was left. */
    stopped,
    pressed,
    run: async (deal: DraftDeal, queue: string[]) => {
      if (!queue.length) return;
      stopped.current = false;
      pressed.current = true;
      if (BACKGROUND) {
        try {
          return await follow(await api<Job>('/api/runs/start', { dealId: deal.id, name: deal.name, brief: briefOf(deal), queue }));
        } catch (e) {
          // 501: the database part is not there, so this page runs the test.
          pressed.current = false;
          if (!(e instanceof ApiError && e.status === 501)) return setErr(said(e, 'Foil could not start the test. Try again in a minute.'));
        }
      }
      await here(deal, queue);
    },
    stop: () => {
      stopped.current = true;
      setNote('Stopping after this run.');
      // supabase-js sends nothing until the answer is read, so this needs its then().
      if (job.current)
        void supabase.rpc(`${db}_stop`, { p_id: job.current }).then(({ error }) => {
          if (error) setErr('Foil could not stop this test, so it is still running. Reload the page and press Stop again.');
        });
    },
  };
}
