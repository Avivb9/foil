// One run: five buyers read one saved copy, and code works out the decision.
// Used by the page while it is open, and by background jobs when it is closed.
import { fail, rpc, secret, useUnits } from '../_saas.js';
import { ROLE_KEYS, runAgent, type Vendor } from './agent.js';
import { toBrief, type DraftBrief } from './brief.js';
import { decide, type Outcome } from './committee.js';
import { editOf } from './edit.js';
import { ProviderError, type Provider } from './providers.js';
import { BudgetError } from './spend.js';

/** Every model call must end inside the function's 120 seconds, or a failed run could not be given back. */
export const BUDGET_MS = 95_000;
/** How much of each vendor's pages a buyer reads: the passages closest to their needs. */
export const CHARS_PER_VENDOR = 3200;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const provider = (): Provider => (process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY ? 'groq' : 'gemini');
export const loadSnapshot = (userId: string, id: string) => rpc<{ vendors: Vendor[] } | null>('saas_foil_server_snapshot', { p_secret: secret(), p_user: userId, p_id: id });
export const overLimit = (limit: number) => `You’ve used all ${limit} runs on your plan this month. Upgrade, or wait for the 1st.`;

/** A run that did not happen, in words for the customer. None of these count against the plan. */
export class RunError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
  get response() {
    return fail(this.message, this.status);
  }
}

export async function runOnce(o: { userId: string; limit: number; dealId: string; snapshotId: string; brief: DraftBrief; budgetMs?: number }): Promise<{ id: number; used: number; outcome: Outcome }> {
  const brief = toBrief(o.dealId, o.brief);
  if (!brief.requirements.length) throw new RunError('Add at least one need to the brief.', 400);
  const snap = await loadSnapshot(o.userId, o.snapshotId);
  if (!snap) throw new RunError('Read the pages first.', 404);
  const used = await useUnits(o.userId, 1, o.limit);
  if (used === null) throw new RunError(overLimit(o.limit), 402);
  try {
    // Stagger the five desks so they do not hit the model API in the same instant.
    const agents = await Promise.all(
      ROLE_KEYS.map((role, k) =>
        sleep(k * 600).then(() => runAgent({ role, brief, vendors: snap.vendors, provider: provider(), charsPerVendor: CHARS_PER_VENDOR, maxAttempts: 3, budgetMs: o.budgetMs ?? BUDGET_MS })),
      ),
    );
    const outcome = decide(agents, brief);
    const payload = { dealId: o.dealId, snapshotId: o.snapshotId, brief, provider: provider(), model: agents[0].model, promptVersion: agents[0].promptVersion, outcome, agents };
    const saved = await rpc<{ id: number }>('saas_foil_server_save', {
      p_secret: secret(),
      p_kind: 'run',
      p_user: o.userId,
      p: { dealId: o.dealId, snapshotId: o.snapshotId, variant: editOf(snap) ? 'edit' : 'as-published', payload },
    });
    return { id: saved.id, used, outcome };
  } catch (e) {
    console.error(e);
    // A failed run does not count against the plan.
    await useUnits(o.userId, -1, o.limit).catch(() => undefined);
    // 429 ends a background test too: this does not fix itself in a minute.
    if (e instanceof BudgetError) throw new RunError(e.message, 429);
    if (e instanceof ProviderError && [429, 503, 504].includes(e.status)) throw new RunError('The AI model is busy. That run was not counted. Wait a minute and try again.', 503);
    throw new RunError('A run failed and was not counted. Try again.', 500);
  }
}
