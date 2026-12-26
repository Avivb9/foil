import { ROLE } from '../data/committee';
import type { DraftDeal, DraftRequirement } from '../store/deals';
import { normalisePage } from './firstPage';

export type BriefFields = Omit<DraftDeal, 'id' | 'createdAt' | 'updatedAt' | 'drafted' | 'buyers' | 'team'>;

/** The four buyers who can own a need. The economic buyer makes the final call instead. */
export const NEED_OWNERS = Object.keys(ROLE).filter((r) => r !== 'economic_buyer');

export const MAX_VENDORS = 4;
export const MAX_NEEDS = 6;
/** The server reads up to three pages for each vendor. */
export const MAX_PAGES = 3;

export const splitPages = (raw: string) => raw.split(/[\s,]+/).filter(Boolean);

/** Ids tie a need to its results, so a new need never takes the id of one that is still in the form. */
export function nextNeedId(existing: { id: string }[]): string {
  const top = Math.max(0, ...existing.map((r) => Number(/^R(\d+)$/.exec(r.id)?.[1] ?? 0)));
  return `R${top + 1}`;
}

export const blankNeed = (existing: DraftRequirement[]): DraftRequirement => ({
  id: nextNeedId(existing),
  text: '',
  owner: NEED_OWNERS[existing.length % NEED_OWNERS.length],
  kind: 'must_have',
});

function pages(raw: string): { ok: string } | { error: string } {
  const parts = splitPages(raw);
  if (parts.length > MAX_PAGES) return { error: `Use up to ${MAX_PAGES} pages.` };
  const clean = parts.map(normalisePage);
  const bad = clean.findIndex((p) => !p);
  if (bad >= 0) return { error: `“${parts[bad]}” is not a web address. Try acme.com/pricing.` };
  return { ok: clean.join(', ') };
}

/** Checks the form. Errors are keyed by the id of the input they belong to, in reading order. */
export function checkBrief(f: BriefFields): { errors: Record<string, string>; clean: BriefFields } {
  const errors: Record<string, string> = {};
  const vendors: BriefFields['vendors'] = [];
  const names = new Set<string>();
  f.vendors.forEach((v, i) => {
    const name = v.name.trim();
    const url = v.url.trim();
    if (i > 0 && !name && !url) return;
    if (!name) errors[`v${i}-name`] = i === 0 ? 'Add your product name.' : 'Add a name for this page.';
    else if (names.has(name.toLowerCase())) errors[`v${i}-name`] = 'Two vendors have this name.';
    names.add(name.toLowerCase());
    if (!url) errors[`v${i}-url`] = i === 0 ? 'Add the page you want to test.' : `Add a page for ${name}, or remove this row.`;
    else {
      const p = pages(url);
      if ('error' in p) errors[`v${i}-url`] = p.error;
      else vendors.push({ name, url: p.ok });
    }
  });
  if (f.name.trim().length < 2) errors.name = 'Give this test a name, such as “Pricing page, January”.';
  const requirements = f.requirements.map((r) => ({ ...r, text: r.text.trim() })).filter((r) => r.text);
  if (!requirements.length) errors[`need-${f.requirements[0]?.id ?? ''}`] = 'Add at least one need.';
  const t = (s: string) => s.trim();
  return { errors, clean: { name: t(f.name), buyer: t(f.buyer), need: t(f.need), budget: t(f.budget), statusQuo: t(f.statusQuo), vendors, requirements } };
}

/** True when the buyers would read something different, so older runs no longer answer the same question. */
export const briefChanged = (a: BriefFields, b: BriefFields) => {
  const key = (d: BriefFields) => JSON.stringify([d.buyer, d.need, d.budget, d.statusQuo, d.requirements.map((r) => [r.id, r.text, r.owner, r.kind])]);
  return key(a) !== key(b);
};

/** True when the copy we hold was read from other vendors or other addresses than the brief now lists. */
export function pagesChanged(vendors: DraftDeal['vendors'], read: { name: string; pages: { url: string }[] }[]): boolean {
  const want = vendors.filter((v) => v.name && v.url.trim()).map((v) => [v.name, ...splitPages(v.url).slice(0, MAX_PAGES)]);
  const have = read.map((v) => [v.name, ...v.pages.map((p) => p.url)]);
  return JSON.stringify(want) !== JSON.stringify(have);
}
