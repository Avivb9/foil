// POST /api/runs/run {dealId, snapshotId, brief} → one full committee run.
// The client calls this once per run, so each request stays well inside the
// function time limit. Each run counts against the plan's monthly allowance.
import { ROLE_KEYS, runAgent, type Vendor } from '../_lib/agent.js';
import { toBrief, type DraftBrief } from '../_lib/brief.js';
import { decide } from '../_lib/committee.js';
import { ProviderError, type Provider } from '../_lib/providers.js';
import { fail, json, requirePaid, rpc, secret, useUnits } from '../_saas.js';

/** Every model call must end inside the function's 120 seconds, or a failed run could not be given back. */
const BUDGET_MS = 95_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: Request): Promise<Response> {
  let refund: (() => Promise<unknown>) | null = null;
  try {
    const gate = await requirePaid(req);
    if (gate instanceof Response) return gate;
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; snapshotId?: string; brief?: DraftBrief };
    const dealId = String(body.dealId ?? '').slice(0, 80);
    const snapshotId = String(body.snapshotId ?? '');
    const brief = toBrief(dealId, body.brief ?? {});
    if (!brief.requirements.length) return fail('Add at least one need to the brief.');

    const snap = await rpc<{ vendors: Vendor[] } | null>('saas_foil_server_snapshot', { p_secret: secret(), p_user: gate.user.id, p_id: snapshotId });
    if (!snap) return fail('Read the pages first.', 404);

    const used = await useUnits(gate.user.id, 1, gate.limit);
    if (used === null) {
      return fail(`You’ve used all ${gate.limit} runs on your plan this month. Upgrade, or wait for the 1st.`, 402);
    }
    refund = () => useUnits(gate.user.id, -1, gate.limit);

    const provider: Provider = process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY ? 'groq' : 'gemini';
    // Stagger the five desks so they do not hit the model API in the same instant.
    const agents = await Promise.all(
      ROLE_KEYS.map((role, k) => sleep(k * 600).then(() => runAgent({ role, brief, vendors: snap.vendors, provider, charsPerVendor: 3200, maxAttempts: 3, budgetMs: BUDGET_MS }))),
    );
    const outcome = decide(agents, brief);
    const record = { dealId, snapshotId, brief, provider, model: agents[0].model, promptVersion: agents[0].promptVersion, outcome, agents };
    const saved = await rpc<{ id: number }>('saas_foil_server_save', {
      p_secret: secret(),
      p_kind: 'run',
      p_user: gate.user.id,
      p: { dealId, snapshotId, variant: 'as-published', payload: record },
    });
    refund = null;
    return json({ id: saved.id, used, limit: gate.limit, outcome });
  } catch (e) {
    console.error(e);
    // A failed run does not count against the plan.
    if (refund) await refund().catch(() => undefined);
    if (e instanceof ProviderError && [429, 503, 504].includes(e.status)) return fail('The AI model is busy. That run was not counted. Wait a minute and try again.', 503);
    return fail('A run failed and was not counted. Try again.', 500);
  }
}
