// POST /api/runs/statement {company, statement, buyers?} → {answers, model, used, limit}
// The five AI buyers read a positioning statement once. Counts as one run. Nothing is saved
// here: the answers go back to the customer's workspace.
import { cleanPanel } from '../_lib/buyers.js';
import { overLimit, provider } from '../_lib/run.js';
import { BudgetError } from '../_lib/spend.js';
import { STATEMENT_MAX, STATEMENT_MIN, askAboutStatement } from '../_lib/statement.js';
import { fail, json, requirePaid, useUnits } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  let refund: (() => Promise<unknown>) | null = null;
  try {
    const gate = await requirePaid(req);
    if (gate instanceof Response) return gate;
    const body = (await req.json().catch(() => ({}))) as { company?: string; statement?: string; buyers?: unknown };
    const statement = String(body.statement ?? '').replace(/\s+/g, ' ').trim();
    if (statement.length < STATEMENT_MIN) return fail('Write a little more of the statement first.');
    if (statement.length > STATEMENT_MAX) return fail(`Keep the statement under ${STATEMENT_MAX.toLocaleString('en-US')} characters.`);

    const used = await useUnits(gate.user.id, 1, gate.limit);
    if (used === null) return fail(overLimit(gate.limit), 402);
    refund = () => useUnits(gate.user.id, -1, gate.limit);
    const r = await askAboutStatement({ company: String(body.company ?? '').trim().slice(0, 80), statement, panel: cleanPanel(body.buyers), provider: provider() });
    refund = null;
    return json({ ...r, used, limit: gate.limit });
  } catch (e) {
    console.error(e);
    // A failed read does not count against the plan.
    if (refund) await refund().catch(() => undefined);
    if (e instanceof BudgetError) return fail(e.message, 429);
    return fail('The AI model did not answer. That read was not counted. Try again in a minute.', 503);
  }
}
