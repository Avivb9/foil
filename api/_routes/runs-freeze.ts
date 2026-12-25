// POST /api/runs/freeze {dealId, vendors:[{name,url}]} → {snapshotId, pages}
// Freezes the customer's vendor pages once, so every committee run for this
// deal reads exactly the same text. Needs a paid plan or an active trial.
import { pageRows, saveSnapshot } from '../_lib/save-snapshot.js';
import { snapshotPage } from '../_lib/snapshot.js';
import { fail, json, requirePaid } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const gate = await requirePaid(req);
    if (gate instanceof Response) return gate;
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; vendors?: { name?: string; url?: string }[] };
    const dealId = String(body.dealId ?? '').slice(0, 80);
    const vendors = (body.vendors ?? [])
      .map((v) => ({ name: String(v.name ?? '').trim().slice(0, 60), url: String(v.url ?? '').trim() }))
      .filter((v) => v.name && v.url)
      .slice(0, 4);
    if (!/^[\w-]{2,80}$/.test(dealId)) return fail('Unknown page test.');
    if (vendors.length < 1) return fail('Add a page address for at least one vendor.');

    const frozen = await Promise.all(
      vendors.map(async (v) => ({ name: v.name, pages: await Promise.all(v.url.split(/[\s,]+/).filter(Boolean).slice(0, 3).map(snapshotPage)) })),
    );
    const readable = frozen.filter((v) => v.pages.some((p) => p.chars > 200));
    if (!readable.length) {
      return fail('None of those pages could be read. Check the addresses are public web pages, not behind a login.', 422);
    }
    const snapshotId = await saveSnapshot(gate.user.id, dealId, frozen);
    return json({ snapshotId, pages: pageRows(frozen) });
  } catch (e) {
    console.error(e);
    return fail('Could not read the pages. Try again in a minute.', 500);
  }
}
