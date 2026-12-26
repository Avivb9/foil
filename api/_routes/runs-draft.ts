// POST /api/runs/draft {dealId, url, name} → {brief, snapshotId, pages, used, limit}
// Reads one page, drafts the brief from it and keeps the copy, so the first test can
// start from the same text. One model call; counts as one run against the plan.
import { draftBrief } from '../_lib/draft.js';
import type { Provider } from '../_lib/providers.js';
import { pageRows, saveSnapshot } from '../_lib/save-snapshot.js';
import { MIN_PAGE_CHARS, snapshotPage } from '../_lib/snapshot.js';
import { BudgetError } from '../_lib/spend.js';
import { fail, json, noRoom, requirePaid, useUnits } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  let refund: (() => Promise<unknown>) | null = null;
  try {
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; url?: string; name?: string };
    const dealId = String(body.dealId ?? '');
    const url = String(body.url ?? '').trim().slice(0, 2000);
    const name = String(body.name ?? '').trim().slice(0, 60) || 'Your product';
    if (!/^[\w-]{2,80}$/.test(dealId)) return fail('Unknown page test.');
    const gate = await requirePaid(req, dealId);
    if (gate instanceof Response) return gate;
    if (!url) return fail('Add a page address.');
    const full = await noRoom(gate, dealId);
    if (full) return full;

    const page = await snapshotPage(url);
    // An error page has words too, and must not be mistaken for the customer's page.
    if (page.error || page.chars < MIN_PAGE_CHARS) {
      return fail(
        page.error
          ? `Foil could not read that page. ${page.error}`
          : 'Foil opened that page but found almost no text on it. Try another page on your site.',
        422,
      );
    }

    const used = await useUnits(gate.holder, 1, gate.limit);
    if (used === null) return fail(`You’ve used all ${gate.limit} runs on your plan this month. Upgrade, or wait for the 1st.`, 402);
    refund = () => useUnits(gate.holder, -1, gate.limit);

    const provider: Provider = process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY ? 'groq' : 'gemini';
    const { draft } = await draftBrief(page, name, provider);
    const vendors = [{ name: draft.product, pages: [page] }];
    const { id: snapshotId } = await saveSnapshot(gate.holder, dealId, vendors);
    refund = null;
    return json({ brief: draft, snapshotId, pages: pageRows(vendors), used, limit: gate.limit });
  } catch (e) {
    console.error(e);
    // A failed draft does not count against the plan.
    if (refund) await refund().catch(() => undefined);
    if (e instanceof BudgetError) return fail(e.message, 429);
    return fail('Foil read the page but could not draft the brief. This did not use a run. Try again, or write the brief yourself.', 503);
  }
}
