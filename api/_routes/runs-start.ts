// POST /api/runs/start {dealId, name, brief, queue:[snapshotId]} → {id, status, done, total, email}
// Starts a test that carries on when the page is closed. 501 until the database part is installed.
import { toBrief, type DraftBrief } from '../_lib/brief.js';
import { MAX_JOB_RUNS, startJob } from '../_lib/jobs.js';
import { fail, json, origin, requirePaid } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const gate = await requirePaid(req);
    if (gate instanceof Response) return gate;
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; name?: string; brief?: DraftBrief; queue?: unknown };
    const dealId = String(body.dealId ?? '');
    if (!/^[\w-]{2,80}$/.test(dealId)) return fail('Unknown page test.');
    const mine = `${gate.user.id.slice(0, 8)}:${dealId}@`;
    const queue = Array.isArray(body.queue) ? body.queue.map(String) : [];
    if (!queue.length || queue.some((id) => !id.startsWith(mine))) return fail('Read the pages first.', 404);
    if (queue.length > MAX_JOB_RUNS) return fail(`Ask for up to ${MAX_JOB_RUNS} runs at a time.`);
    if (!toBrief(dealId, body.brief ?? {}).requirements.length) return fail('Add at least one need to the brief.');
    const job = await startJob(gate.user.id, origin(req), { dealId, name: String(body.name ?? '').slice(0, 120), brief: body.brief ?? {}, queue });
    return job ? json(job) : fail('Background tests are not switched on.', 501);
  } catch (e) {
    console.error(e);
    return fail('Foil could not start the test. Try again in a minute.', 500);
  }
}
