// POST /api/runs/start {dealId, name, brief, queue:[snapshotId]} → {id, status, done, total, email}
// Starts a test that carries on when the page is closed. 501 until the database part is installed.
import { toBrief, type DraftBrief } from '../_lib/brief.js';
import { MAX_JOB_RUNS, startJob } from '../_lib/jobs.js';
import { fail, isCopyOf, json, noRoom, origin, requirePaid } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; name?: string; brief?: DraftBrief; queue?: unknown };
    const dealId = String(body.dealId ?? '');
    if (!/^[\w-]{2,80}$/.test(dealId)) return fail('Unknown page test.');
    const gate = await requirePaid(req, dealId);
    if (gate instanceof Response) return gate;
    const queue = Array.isArray(body.queue) ? body.queue.map(String) : [];
    if (!queue.length || queue.some((id) => !isCopyOf(gate, dealId, id))) return fail('Read the pages first.', 404);
    if (queue.length > MAX_JOB_RUNS) return fail(`Ask for up to ${MAX_JOB_RUNS} runs at a time.`);
    if (!toBrief(dealId, body.brief ?? {}).requirements.length) return fail('Add at least one need to the brief.');
    const full = await noRoom(gate, dealId);
    if (full) return full;
    const job = await startJob(gate.holder, origin(req), { dealId, name: String(body.name ?? '').slice(0, 120), brief: body.brief ?? {}, queue, email: gate.user.email, by: gate.user.id });
    return job ? json(job) : fail('Background tests are not switched on.', 501);
  } catch (e) {
    console.error(e);
    return fail('Foil could not start the test. Try again in a minute.', 500);
  }
}
