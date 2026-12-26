// POST /api/runs/edit {dealId, snapshotId, url, edit, brief} → {snapshotId}
// Copies a saved page with one paragraph changed, so buyers can judge an edit nobody
// has published. No model call, so it does not use a run. With edit.filler, Foil writes the
// paragraph itself: one that answers nothing, to see whether the buyers fall for it.
import { ROLE_KEYS, queriesFor, type RoleKey } from '../_lib/agent.js';
import { toBrief, type DraftBrief } from '../_lib/brief.js';
import { EDIT_MIN, applyEdit, cleanEditText, editOf, fillerFor, gaps, placeFor, type PageEdit } from '../_lib/edit.js';
import { buildPacks } from '../_lib/evidence.js';
import { CHARS_PER_VENDOR, loadSnapshot } from '../_lib/run.js';
import { saveEditedCopy } from '../_lib/save-snapshot.js';
import { fail, isCopyOf, json, requirePaid } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json().catch(() => ({}))) as { dealId?: string; snapshotId?: string; url?: string; edit?: Partial<PageEdit>; brief?: DraftBrief };
    const baseId = String(body.snapshotId ?? '');
    const dealId = String(body.dealId ?? '');
    const gate = await requirePaid(req, dealId);
    if (gate instanceof Response) return gate;
    const base = isCopyOf(gate, dealId, baseId) ? await loadSnapshot(gate.holder, baseId) : null;
    if (!base) return fail('Read the pages first.', 404);
    // Every edit starts from the published words, so its result says what that one paragraph did.
    if (editOf(base)) return fail('Start from your published page, not from another edit.');

    const brief = toBrief(dealId, body.brief ?? {});
    const need = brief.requirements.find((r) => r.id === body.edit?.need);
    const owner = ROLE_KEYS.find((r) => r === need?.owner);
    if (!need || !owner) return fail('Choose the need this paragraph answers.');
    const own = base.vendors[0];
    const filler = body.edit?.filler === true;
    const page = filler ? own?.pages.find((p) => p.text) : own?.pages.find((p) => p.url === body.url);

    const text = cleanEditText(filler ? fillerFor(need.text) : body.edit?.text);
    const at = filler ? (page && placeFor(page.text, need.text)) ?? '' : String(body.edit?.at ?? '');
    const how = filler || body.edit?.how === 'below' ? 'below' : 'replace';
    if (text.length < EDIT_MIN) return fail('Write at least one full sentence.');
    if (gaps(text).length) return fail('Fill in the parts in square brackets first. Say only what is true.');
    if (how === 'replace' && text === at) return fail('This is the text already on your page. Change it first.');

    const changed = page && applyEdit(page.text, { at, how, text });
    if (!page || !changed) return fail('That paragraph is not on the saved copy of your page. Read the pages again, then edit it.', 409);

    const edit: PageEdit = { of: baseId, at, how, text, need: need.id, owner, ...(filler ? { filler: true as const } : {}) };
    const vendors = base.vendors.map((v) => (v !== own ? v : { ...v, pages: v.pages.map((p) => (p !== page ? p : { ...p, text: changed, edit })) }));
    if (!reads(owner, brief, vendors, text)) {
      return fail('This buyer reads the parts of your page closest to their needs, and this paragraph would not be one of them. Use the words of the need in it. No runs were used.', 422);
    }
    return json({ snapshotId: await saveEditedCopy(gate.holder, dealId, baseId, vendors) });
  } catch (e) {
    console.error(e);
    return fail('Foil could not save your edit. Try again in a minute.', 500);
  }
}

/** True when the buyer would be shown the new paragraph. A test of words they never read says nothing. */
function reads(owner: RoleKey, brief: ReturnType<typeof toBrief>, vendors: Parameters<typeof buildPacks>[0], text: string): boolean {
  const pack = buildPacks(vendors, queriesFor(owner, brief), { charsPerVendor: CHARS_PER_VENDOR }).get(vendors[0].name) ?? [];
  return pack.some((p) => p.text.split('\n').includes(text));
}
