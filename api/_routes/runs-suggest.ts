// POST /api/runs/suggest {dealId, snapshotId, owner, need, current?} → {text, used, limit}
// Drafts one paragraph from the saved page. One model call; counts as one run against the plan.
import { ROLE_KEYS } from '../_lib/agent.js';
import { loadSnapshot, overLimit, provider } from '../_lib/run.js';
import { BudgetError } from '../_lib/spend.js';
import { suggestParagraph } from '../_lib/suggest.js';
import { fail, isCopyOf, json, requirePaid, useUnits } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  let refund: (() => Promise<unknown>) | null = null;
  try {
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; snapshotId?: string; owner?: string; need?: string; current?: string };
    const owner = ROLE_KEYS.find((r) => r === body.owner);
    const need = String(body.need ?? '').trim().slice(0, 200);
    if (!owner || !need) return fail('Choose the need this paragraph answers.');
    const dealId = String(body.dealId ?? '').slice(0, 80);
    const copyId = String(body.snapshotId ?? '');
    const gate = await requirePaid(req, dealId);
    if (gate instanceof Response) return gate;
    const snap = isCopyOf(gate, dealId, copyId) ? await loadSnapshot(gate.holder, copyId) : null;
    if (!snap?.vendors[0]?.pages.some((p) => p.text)) return fail('Read the pages first.', 404);

    const used = await useUnits(gate.holder, 1, gate.limit);
    if (used === null) return fail(overLimit(gate.limit), 402);
    refund = () => useUnits(gate.holder, -1, gate.limit);
    const text = await suggestParagraph(snap.vendors[0], { owner, need, current: String(body.current ?? '').slice(0, 1200) || undefined }, provider());
    refund = null;
    return json({ text, used, limit: gate.limit });
  } catch (e) {
    console.error(e);
    // A failed suggestion does not count against the plan.
    if (refund) await refund().catch(() => undefined);
    if (e instanceof BudgetError) return fail(e.message, 429);
    return fail('Foil could not draft a paragraph. This did not use a run. Try again, or write it yourself.', 503);
  }
}
