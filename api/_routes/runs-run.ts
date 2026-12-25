// POST /api/runs/run {dealId, snapshotId, brief} → one full committee run.
// The client calls this once per run, so each request stays well inside the
// function time limit. Each run counts against the plan's monthly allowance.
import type { DraftBrief } from '../_lib/brief.js';
import { RunError, runOnce } from '../_lib/run.js';
import { fail, json, requirePaid } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const gate = await requirePaid(req);
    if (gate instanceof Response) return gate;
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; snapshotId?: string; brief?: DraftBrief };
    const r = await runOnce({ userId: gate.user.id, limit: gate.limit, dealId: String(body.dealId ?? '').slice(0, 80), snapshotId: String(body.snapshotId ?? ''), brief: body.brief ?? {} });
    return json({ ...r, limit: gate.limit });
  } catch (e) {
    if (e instanceof RunError) return e.response;
    console.error(e);
    return fail('A run failed and was not counted. Try again.', 500);
  }
}
