// Background tests. A job is a list of saved copies to read, one run each. The open page
// works through it, and a schedule in the database takes over when the page is closed.
// Needs supabase/foil_jobs.sql. Until that is applied, start() says so and the page runs the test itself.
import { getAccount, rpc, secret } from '../_saas.js';
import { runLimit } from './plans.js';
import type { DraftBrief } from './brief.js';
import { canMail, sendMail } from './mail.js';
import { BUDGET_MS, RunError, runOnce } from './run.js';

export const MAX_JOB_RUNS = 40;

export interface Job {
  id: string;
  dealId: string;
  status: 'running' | 'done' | 'stopped' | 'failed';
  done: number;
  total: number;
  error: string | null;
  /** Who pressed the button. In a team, the others see that name. */
  by?: string | null;
}
interface ClaimedJob extends Job {
  userId: string;
  lease: string;
  misses: number;
  origin: string;
  /** Saved copies in the order they are read. */
  queue: string[];
  /** The person who pressed the button gets the email. In a team, that need not be the one who pays. */
  payload: { brief: DraftBrief; name: string; email?: string | null; by?: string };
}

/** Null when the database part is not installed. */
export async function startJob(userId: string, origin: string, o: { dealId: string; name: string; brief: DraftBrief; queue: string[]; email?: string | null; by?: string }): Promise<(Job & { email: boolean }) | null> {
  try {
    const job = await rpc<Job>('saas_foil_job_start', { p_secret: secret(), p_user: userId, p_deal: o.dealId, p_origin: origin, p_queue: o.queue, p_payload: { brief: o.brief, name: o.name, email: o.email, by: o.by } });
    // When a teammate's test was already running, this returns that one, and the email goes to them.
    return { ...job, email: canMail() && job.by === o.by };
  } catch (e) {
    if (/ 404: /.test((e as Error).message)) return null;
    throw e;
  }
}

/** The open page asks as the signed-in customer. The schedule asks with the job's own token. */
type Who = { userId: string } | { token: string };

/** Does the next run of a job. Null when the job is finished, or someone else is on it right now. */
export async function stepJob(jobId: string, who: Who): Promise<(Job & { used?: number; limit?: number }) | null> {
  const t0 = Date.now();
  const away = 'token' in who;
  const claim = () => rpc<ClaimedJob | null>('saas_foil_job_claim', { p_secret: secret(), p_id: jobId, p_user: away ? null : who.userId, p_token: away ? who.token : null });
  let last: (Job & { used?: number; limit?: number }) | null = null;
  // With the page closed, one visit does several runs. Each must still end inside the function's 120 seconds.
  do {
    const job = await claim();
    if (!job) break;
    const report = (error: string | null, final = false) => rpc<Job>('saas_foil_job_report', { p_secret: secret(), p_id: job.id, p_lease: job.lease, p_error: error, p_final: final });
    const account = await getAccount(job.userId);
    const limit = runLimit(account);
    if (!account || !limit) {
      last = await report('Your trial or plan has ended. Finished runs are saved.', true);
      break;
    }
    try {
      const r = await runOnce({ userId: job.userId, limit, dealId: job.dealId, snapshotId: job.queue[job.done], brief: job.payload.brief, budgetMs: Math.min(BUDGET_MS, 112_000 - (Date.now() - t0)) });
      last = { ...(await report(null)), used: r.used, limit };
    } catch (e) {
      const known = e instanceof RunError ? e : new RunError('A run failed and was not counted. Try again.', 500);
      // A busy model gets another try. A full plan or a missing copy will not fix itself.
      last = await report(known.message, known.status < 500);
    }
    if (away && last.status !== 'running') await tell(job.payload.email ?? account.email, job, last);
  } while (away && last.status === 'running' && last.error === null && Date.now() - t0 < 55_000);
  return last;
}

/** Only when the page was closed at the end: someone who is watching does not need an email. */
async function tell(email: string | null, job: ClaimedJob, end: Job) {
  if (!email || end.status === 'stopped') return;
  const name = job.payload.name.replace(/\s+/g, ' ').slice(0, 80) || 'your page';
  const link = `${job.origin}/deals/${job.dealId}`;
  const ok = end.status === 'done';
  await sendMail(email, ok ? `Your page test is done: ${name}` : `Your page test stopped early: ${name}`, [
    ok ? `The buyers finished reading “${name}”. ${end.done} ${end.done === 1 ? 'run is' : 'runs are'} saved.` : `Foil finished ${end.done} of ${end.total} runs of “${name}”, then stopped. ${end.error ?? ''}`.trim(),
    `See who says no, and why: ${link}`,
    'You get this email because you started a test and closed the page before it ended.',
  ]).catch((e) => console.error(e));
}
