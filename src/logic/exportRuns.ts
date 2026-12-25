import { versionOf } from '../../api/_lib/buyers';
import type { RoleKey } from '../../api/_lib/agent';
import { editOf } from '../../api/_lib/edit';
import { ROLE } from '../data/committee';
import type { DraftDeal } from '../store/deals';
import { askedIn, type Run, type SavedCopy } from './pageTest';

/** What the buyers read in a run: the page as published, your edit, or the filler check. */
export const copyKind = (c?: SavedCopy) => {
  const e = c && editOf(c);
  return !e ? 'published page' : e.filler ? 'filler check' : 'unpublished edit';
};

const COLUMNS = ['run', 'date', 'copy', 'copy_id', 'buyer', 'buyer_version', 'vendor', 'need_id', 'need', 'buyers_own_need', 'answer', 'answer_before_quote_check', 'quote', 'quote_found_on_page', 'page', 'note', 'decision', 'decision_reason', 'model', 'prompt_version'] as const;
type Row = Record<(typeof COLUMNS)[number], string | number>;

/** One row for every answer: each buyer, on each need, for each vendor, in each run. */
export function answerRows(runs: Run[], copies: SavedCopy[], deal: DraftDeal): Row[] {
  const now = new Map(askedIn(deal).map((r) => [r.id, r]));
  return runs.flatMap((r) => {
    const asked = new Map((r.brief?.requirements ?? []).map((q) => [q.id, q]));
    const copy = copies.find((c) => c.id === r.snapshotId);
    return r.agents.flatMap((a) =>
      a.vendors.flatMap((v) =>
        v.requirements.map((q): Row => {
          const need = asked.get(q.id) ?? now.get(q.id);
          return {
            run: r.id,
            date: r.createdAt,
            copy: copyKind(copy),
            copy_id: r.snapshotId,
            buyer: ROLE[a.role] ?? a.role,
            buyer_version: versionOf(r.brief?.buyers, a.role as RoleKey),
            vendor: v.vendor,
            need_id: q.id,
            need: need?.text ?? '',
            buyers_own_need: need?.owner === a.role ? 'yes' : 'no',
            answer: q.effective,
            answer_before_quote_check: q.status ?? q.effective,
            quote: q.quote ?? '',
            quote_found_on_page: q.quote ? (q.citation?.status?.startsWith('verified') ? 'yes' : 'no') : '',
            page: q.url ?? '',
            note: q.note ?? '',
            decision: r.outcome.result === 'win' ? (r.outcome.vendor ?? '') : 'no vendor chosen',
            decision_reason: r.outcome.why,
            model: a.model ?? '',
            prompt_version: a.promptVersion ?? '',
          };
        }),
      ),
    );
  });
}

/** A cell that starts like a formula would run in a spreadsheet, and this text comes from web pages. */
const cell = (x: string | number) => {
  const s = typeof x === 'string' && /^[=+\-@\t\r]/.test(x) ? `'${x}` : String(x);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: Row[]) => [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','))].join('\r\n');

/** Everything about one test except the page text, which stays with Foil. */
export const toJson = (runs: Run[], copies: SavedCopy[], deal: DraftDeal) =>
  JSON.stringify(
    {
      test: { name: deal.name, buyer: deal.buyer, need: deal.need, budget: deal.budget, statusQuo: deal.statusQuo, vendors: deal.vendors, needs: askedIn(deal) },
      copies: copies.map((c) => ({ id: c.id, savedAt: c.createdAt, kind: copyKind(c), edit: editOf(c), pages: c.vendors.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, characters: p.chars, error: p.error ?? null }))) })),
      runs,
    },
    null,
    2,
  );

export const fileName = (name: string, ending: string) => `foil-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'test'}.${ending}`;
