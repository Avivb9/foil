// POST /api/runs/run {dealId, snapshotId, brief} → one full committee run.
// The client calls this once per run, so each request stays well inside the
// function time limit. Each run counts against the plan's monthly allowance.
import { ROLE_KEYS, runAgent, type DealBrief, type RoleKey, type Vendor } from '../_lib/agent.js';
import { decide } from '../_lib/committee.js';
import type { Provider } from '../_lib/providers.js';
import { fail, json, requirePaid, rpc, secret, useUnits } from '../_saas.js';

export const config = { maxDuration: 120 };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const STOP = new Set(['with', 'that', 'this', 'from', 'have', 'than', 'they', 'their', 'into', 'more', 'less', 'your', 'about', 'should', 'must', 'without']);

interface DraftBrief {
  name?: string;
  buyer?: string;
  need?: string;
  budget?: string;
  statusQuo?: string;
  stack?: string[];
  requirements?: { id?: string; text?: string; owner?: string; kind?: string }[];
}

/** Turns the brief the customer wrote into the shape the agents read. */
function toBrief(dealId: string, d: DraftBrief): DealBrief {
  const reqs = (d.requirements ?? [])
    .filter((r) => r.text && String(r.text).trim())
    .slice(0, 8)
    .map((r, i) => {
      const text = String(r.text).trim().slice(0, 200);
      const owner = (ROLE_KEYS as string[]).includes(String(r.owner)) ? (r.owner as RoleKey) : 'champion';
      const terms = [...new Set(text.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length >= 4 && !STOP.has(w)))];
      return { id: String(r.id || `R${i + 1}`).slice(0, 8), kind: r.kind === 'deal_breaker' ? ('deal_breaker' as const) : ('must_have' as const), text, owner, terms };
    });
  const s = (v: unknown, fallback: string) => String(v ?? '').trim().slice(0, 300) || fallback;
  return {
    id: dealId,
    buyer: s(d.buyer, 'A B2B company evaluating vendors'),
    need: s(d.need, 'Not stated'),
    stack: (d.stack ?? []).map(String).slice(0, 8),
    budget: s(d.budget, 'Not stated'),
    statusQuo: s(d.statusQuo, 'Keep the current approach'),
    requirements: reqs,
  };
}

export async function POST(req: Request): Promise<Response> {
  let refund: (() => Promise<unknown>) | null = null;
  try {
    const gate = await requirePaid(req);
    if (gate instanceof Response) return gate;
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; snapshotId?: string; brief?: DraftBrief };
    const dealId = String(body.dealId ?? '');
    const snapshotId = String(body.snapshotId ?? '');
    const brief = toBrief(dealId, body.brief ?? {});
    if (!brief.requirements.length) return fail('Add at least one requirement to the brief.');

    const snap = await rpc<{ vendors: Vendor[] } | null>('saas_foil_server_snapshot', { p_secret: secret(), p_user: gate.user.id, p_id: snapshotId });
    if (!snap) return fail('Freeze the pages first.', 404);

    const used = await useUnits(gate.user.id, 1, gate.limit);
    if (used === null) {
      return fail(`You’ve used all ${gate.limit} committee runs on your plan this month. Upgrade or wait for the 1st.`, 402);
    }
    refund = () => useUnits(gate.user.id, -1, gate.limit);

    const provider: Provider = process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY ? 'groq' : 'gemini';
    // Stagger the five desks so they do not hit the model API in the same instant.
    const agents = await Promise.all(
      ROLE_KEYS.map((role, k) => sleep(k * 600).then(() => runAgent({ role, brief, vendors: snap.vendors, provider, charsPerVendor: 3200, maxAttempts: 3 }))),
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
    const msg = e instanceof Error ? e.message : '';
    if (/429|rate|quota/i.test(msg)) return fail('The model service is busy. Wait a minute and run again.', 503);
    return fail('That committee run failed and was not counted. Try again.', 500);
  }
}
