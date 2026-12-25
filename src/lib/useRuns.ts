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
}
interface Job {
  id: string;
  status: 'running' | 'done' | 'stopped' | 'failed' | 'waiting';
  done: number;
  total: number;
  error: string | null;
  email?: boolean;
  used?: number;
}

/** Worth one more try: no answer, or a problem on the server's side. */
const passing = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status >= 500);
const said = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
export const briefOf = (d: DraftDeal) => ({ buyer: d.buyer, need: d.need, budget: d.budget, statusQuo: d.statusQuo, requirements: d.requirements, buyers: unsaid(d.buyers) });

/**
 * Runs a list of saved copies past the buyers, one run each. As a background job when that is
 * switched on, and otherwise from this page, which then has to stay open.
 */
export function useRuns(dealId: string, enabled: boolean, onRun: (used?: number) => Promise<void>) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const stopped = useRef(false);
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
        setProgress({ done: now.done, of: now.total, away: true, email: !!now.email });
        let next: Job;
        try {
          next = await api<Job>('/api/runs/step', { jobId: first.id });
          if (next.status === 'waiting') {
            // Someone else is on this run: another tab, or the schedule after this page was closed.
            await pause(4);
            const { data, error } = await supabase.rpc('saas_foil_job', { p_deal: dealId });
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
      if (now.status === 'failed') setErr(`${now.error ?? 'The test stopped early.'}${now.done ? ` ${now.done} of ${now.total} runs finished and are saved.` : ''}`);
      setNote(null);
      setProgress(null);
    },
    [dealId],
  );

  // Leaving the page stops this page's part. Finished runs are saved, and a background job carries on.
  useEffect(() => {
    stopped.current = false;
    if (BACKGROUND && enabled)
      void supabase.rpc('saas_foil_job', { p_deal: dealId }).then(({ data }) => {
        const j = data as Job | null;
        if (j?.status === 'running' && !job.current && !stopped.current) void follow(j);
      });
    return () => {
      stopped.current = true;
    };
  }, [dealId, enabled, follow]);

  const here = async (deal: DraftDeal, queue: string[]) => {
    let done = 0;
    let missed = 0;
    while (done < queue.length && !stopped.current) {
      setProgress({ done, of: queue.length, away: false, email: false });
      try {
        const r = await api<{ used: number }>('/api/runs/run', { dealId: deal.id, snapshotId: queue[done], brief: briefOf(deal) });
        missed = 0;
        done++;
        setProgress({ done, of: queue.length, away: false, email: false });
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
        setErr(`${said(e, 'A run failed. Try again.')}${done ? ` ${done} of ${queue.length} runs finished and are saved.` : ''}`);
        await after.current();
        break;
      }
    }
    setNote(null);
    setProgress(null);
  };

  return {
    progress,
    note,
    err,
    setNote,
    setErr,
    /** True once Stop was pressed or the page was left. */
    stopped,
    run: async (deal: DraftDeal, queue: string[]) => {
      if (!queue.length) return;
      stopped.current = false;
      if (BACKGROUND) {
        try {
          return await follow(await api<Job>('/api/runs/start', { dealId: deal.id, name: deal.name, brief: briefOf(deal), queue }));
        } catch (e) {
          // 501: the database part is not there, so this page runs the test.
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
        void supabase.rpc('saas_foil_job_stop', { p_id: job.current }).then(({ error }) => {
          if (error) setErr('Foil could not stop this test, so it is still running. Reload the page and press Stop again.');
        });
    },
  };
}
