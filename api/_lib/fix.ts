// "Fix the blocker": the model drafts ONE proof paragraph for the requirement
// that blocked your deal. It may only restate what your own pages already say;
// anything it would need to invent goes in [brackets] for the PMM to confirm.
// A person approves or edits the draft before it is tested (human in the loop).
import { ROLES, type DealBrief, type Vendor } from './agent.js';
import { checkQuote, normalisedPages } from './citations.js';
import { buildPacks } from './evidence.js';
import { callModel, parseJson } from './providers.js';

export const FIX_PROMPT_VERSION = 'fix-v1';

export interface FixDraft {
  requirement: string;
  vendor: string;
  url: string;
  heading: string;
  paragraph: string;
  toConfirm: string[]; // bracketed placeholders the PMM must fill or delete
  grounding: { quote: string; status: string }[];
  why: string;
}

export async function draftFix(opts: {
  brief: DealBrief;
  vendor: Vendor;
  requirementId: string;
  concerns: string[]; // what the owner agent said, verbatim notes
}): Promise<FixDraft> {
  const req = opts.brief.requirements.find((r) => r.id === opts.requirementId);
  if (!req) throw new Error('unknown requirement');
  const role = ROLES[req.owner];
  const packs = buildPacks([opts.vendor], [{ id: req.id, terms: [...req.terms, ...req.text.split(/\s+/)], weight: 2 }], {
    charsPerVendor: 3000,
  });
  const evidence = (packs.get(opts.vendor.name) ?? []).map((p) => `[${p.url}]\n${p.text}`).join('\n…\n');
  // put the block on the page that already talks about this requirement most (pricing proof → pricing page)
  const hits = new Map<string, number>();
  for (const p of packs.get(opts.vendor.name) ?? []) hits.set(p.url, (hits.get(p.url) ?? 0) + 1);
  const target = [...hits.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? opts.vendor.pages.find((p) => p.text)?.url ?? opts.vendor.pages[0]?.url ?? '';

  const system = `You are a senior product marketer at ${opts.vendor.name}. A buyer's ${role.title} blocked the deal on one requirement.
Write ONE short proof block for ${opts.vendor.name}'s page that would answer that person.
Rules:
- 1 heading (max 8 words) + 1 paragraph (40-80 words). Concrete, no hype words.
- Use ONLY facts that appear in the excerpts from ${opts.vendor.name}'s own pages. Never invent numbers, certifications, integrations or prices.
- If the paragraph needs a fact that is not in the excerpts, write it as a placeholder in square brackets, e.g. [confirm: EU data center location]. The PMM will fill or delete it.
- "grounding": up to 3 exact quotes (8-30 words) copied from the excerpts that your paragraph relies on.
Reply with JSON only: {"heading":string,"paragraph":string,"grounding":[string],"why":string}`;
  const user = `Buyer: ${opts.brief.buyer}
Requirement ${req.id} (${req.kind === 'deal_breaker' ? 'deal-breaker' : 'must-have'}): ${req.text}
Owner: ${role.title}. ${role.mandate}
What the owner said about ${opts.vendor.name}:
${opts.concerns.map((c) => `- ${c}`).join('\n') || '- (no note)'}

EXCERPTS FROM ${opts.vendor.name.toUpperCase()}'S PAGES
${evidence || '(nothing relevant found on the page)'}`;

  const res = await callModel({ provider: 'gemini', system, user, temperature: 0.4 }, 3);
  const raw = parseJson<{ heading?: string; paragraph?: string; grounding?: string[]; why?: string }>(res.text);
  const norm = normalisedPages(opts.vendor.pages.filter((p) => p.text));
  const paragraph = String(raw.paragraph ?? '').trim();
  return {
    requirement: req.id,
    vendor: opts.vendor.name,
    url: target,
    heading: String(raw.heading ?? '').trim().slice(0, 80),
    paragraph,
    toConfirm: [...paragraph.matchAll(/\[([^\]]{2,120})\]/g)].map((m) => m[1]),
    grounding: (raw.grounding ?? []).slice(0, 3).map((q) => ({ quote: q, status: checkQuote(q, null, norm).status })),
    why: String(raw.why ?? '').slice(0, 300),
  };
}

/** Insert approved proof blocks into the frozen pages; everything else stays byte-identical. */
export function applyEdits(vendors: Vendor[], edits: { vendor: string; url: string; insert: string }[]): Vendor[] {
  return vendors.map((v) => {
    const mine = edits.filter((e) => e.vendor === v.name);
    if (!mine.length) return v;
    return {
      ...v,
      pages: v.pages.map((p, i) => {
        const here = mine.filter((e) => e.url === p.url || (!v.pages.some((q) => q.url === e.url) && i === 0));
        if (!here.length) return p;
        const lines = p.text.split('\n');
        const headerEnd = lines.findIndex((l) => !/^(TITLE|DESCRIPTION):/.test(l));
        const at = headerEnd === -1 ? lines.length : headerEnd;
        const text = [...lines.slice(0, at), ...here.map((e) => e.insert), ...lines.slice(at)].join('\n');
        return { ...p, text, chars: text.length };
      }),
    };
  });
}
