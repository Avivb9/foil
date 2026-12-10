// POST /api/runs/freeze {dealId, vendors:[{name,url}]} → {snapshotId, pages}
// Freezes the customer's vendor pages once, so every committee run for this
// deal reads exactly the same text. Needs a paid plan or an active trial.
import { createHash } from 'node:crypto';
import { snapshotPage } from '../_lib/snapshot.js';
import { fail, json, requirePaid, rpc, secret } from '../_saas.js';

export const config = { maxDuration: 60 };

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
    if (!/^[\w-]{2,80}$/.test(dealId)) return fail('Unknown deal.');
    if (vendors.length < 1) return fail('Add a page address for at least one vendor.');

    const frozen = await Promise.all(
      vendors.map(async (v) => ({ name: v.name, pages: await Promise.all(v.url.split(/[\s,]+/).filter(Boolean).slice(0, 3).map(snapshotPage)) })),
    );
    const readable = frozen.filter((v) => v.pages.some((p) => p.chars > 200));
    if (!readable.length) {
      return fail('None of those pages could be read. Check the addresses are public web pages, not behind a login.', 422);
    }
    const fingerprint = createHash('sha256')
      .update(frozen.flatMap((v) => v.pages.map((p) => p.sha256)).join(''))
      .digest('hex')
      .slice(0, 10);
    const id = `${gate.user.id.slice(0, 8)}:${dealId}@${new Date().toISOString().slice(0, 10)}-${fingerprint}`;
    await rpc('saas_foil_server_save', {
      p_secret: secret(),
      p_kind: 'snapshot',
      p_user: gate.user.id,
      p: { id, dealId, payload: { id, dealId, createdAt: new Date().toISOString(), vendors: frozen } },
    });
    return json({
      snapshotId: id,
      pages: frozen.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, status: p.status, chars: p.chars, truncated: p.truncated, error: p.error ?? null }))),
    });
  } catch (e) {
    console.error(e);
    return fail('Could not freeze the pages. Try again in a minute.', 500);
  }
}
