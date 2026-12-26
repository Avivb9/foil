// POST /api/runs/freeze {dealId, vendors:[{name,url}], previousId?} → {snapshotId, changed, pages}
// Freezes the customer's vendor pages once, so every committee run for this
// deal reads exactly the same text. Needs a paid plan or an active trial.
import { pageRows, saveSnapshot } from '../_lib/save-snapshot.js';
import { MIN_PAGE_CHARS, snapshotPage } from '../_lib/snapshot.js';
import { fail, json, noRoom, requirePaid } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; vendors?: { name?: string; url?: string }[]; previousId?: string };
    const dealId = String(body.dealId ?? '').slice(0, 80);
    const vendors = (Array.isArray(body.vendors) ? body.vendors : [])
      .map((v) => ({ name: String(v.name ?? '').trim().slice(0, 60), url: String(v.url ?? '').trim() }))
      .filter((v) => v.name && v.url)
      .slice(0, 4);
    if (!/^[\w-]{2,80}$/.test(dealId)) return fail('Unknown page test.');
    const gate = await requirePaid(req, dealId);
    if (gate instanceof Response) return gate;
    if (vendors.length < 1) return fail('Add a page address for at least one vendor.');
    const full = await noRoom(gate, dealId);
    if (full) return full;

    const frozen = await Promise.all(
      vendors.map(async (v) => ({ name: v.name, pages: await Promise.all(v.url.split(/[\s,]+/).filter(Boolean).slice(0, 3).map(snapshotPage)) })),
    );
    // The first vendor is the customer's own page. Without it there is nothing to test, and the last good copy stays.
    const own = frozen[0].pages;
    if (!own.some((p) => p.chars >= MIN_PAGE_CHARS)) {
      return fail(`Foil could not read your page. ${own.find((p) => p.error)?.error ?? 'It has almost no text, or needs a browser to show it.'} The buyers were not asked.`, 422);
    }
    const { id, changed } = await saveSnapshot(gate.holder, dealId, frozen, body.previousId ? String(body.previousId) : undefined);
    return json({ snapshotId: id, changed, pages: pageRows(frozen) });
  } catch (e) {
    console.error(e);
    return fail('Foil could not save a copy of the pages. Try again in a minute.', 500);
  }
}
