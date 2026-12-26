// POST /api/runs/step {jobId, dealId | token} → the job after its next run, or {status: 'waiting'}
// The open page calls this again and again. With a token the call comes from the
// database's schedule, for a job whose page was closed.
import { stepJob } from '../_lib/jobs.js';
import { fail, json, requirePaid } from '../_saas.js';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as { jobId?: string; dealId?: string; token?: string };
    const jobId = String(body.jobId ?? '');
    if (!UUID.test(jobId)) return fail('Unknown test.', 404);
    if (body.token !== undefined) {
      if (!UUID.test(String(body.token))) return fail('Unknown test.', 404);
      return json((await stepJob(jobId, { token: String(body.token) })) ?? { status: 'waiting' });
    }
    const gate = await requirePaid(req, String(body.dealId ?? '').slice(0, 80));
    if (gate instanceof Response) return gate;
    return json((await stepJob(jobId, { userId: gate.holder })) ?? { status: 'waiting' });
  } catch (e) {
    console.error(e);
    return fail('Foil lost touch with this test for a moment. Finished runs are saved.', 503);
  }
}
