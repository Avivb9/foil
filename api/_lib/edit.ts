// One paragraph changed on a saved copy of a page. No imports that need a server: the
// app uses the same code to find the paragraph and to tell edited copies from published ones.
import { normalise } from './citations.js';

export interface PageEdit {
  /** The published copy this was made from. */
  of: string;
  /** The page's line that changes, exactly as it was saved. */
  at: string;
  /** Rewrite that line, or put a new paragraph under it. */
  how: 'replace' | 'below';
  text: string;
  /** The need this edit is meant to answer, and the buyer who owns it. */
  need: string;
  owner: string;
  /** A check of the buyers, not of the page: this paragraph names the need and answers nothing. */
  filler?: true;
}

/** On topic, and empty. A buyer who reads for proof says no to it as often as before. */
export const fillerFor = (need: string) => `Buyers often ask us about this: “${need.replace(/[“”[\]]/g, ' ').replace(/[.\s]+$/, '').trim()}”. It is a common question, and we hear it from many teams.`;

export const EDIT_MIN = 20;
export const EDIT_MAX = 1200;

/** Lines the reader sees. The title and description of a page are kept apart by the saved copy. */
export const isHeader = (line: string) => /^(TITLE|DESCRIPTION): /.test(line);

/** One paragraph, on one line, the way saved pages keep them. */
export const cleanEditText = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, EDIT_MAX);

/** Facts the writer still has to fill in, such as "[name the region]". */
export const gaps = (text: string) => text.match(/\[[^\]]{2,}\]/g) ?? [];

/**
 * Changes one paragraph and leaves every other line as it was. Null when the line is not on
 * the page. Pages often hold the same long line twice, once for phones, so a rewrite covers each copy.
 */
export function applyEdit(page: string, e: Pick<PageEdit, 'at' | 'how' | 'text'>): string | null {
  const lines = page.split('\n');
  const first = lines.indexOf(e.at);
  if (first < 0 || isHeader(e.at)) return null;
  if (e.how === 'below') return [...lines.slice(0, first + 1), e.text, ...lines.slice(first + 1)].join('\n');
  return lines.map((l) => (l === e.at ? e.text : l)).join('\n');
}

/** The line a quote came from. Buyers may quote part of a line, or run two lines together. */
export function lineOf(page: string, quote: string): string | null {
  const q = normalise(quote);
  if (!q) return null;
  const lines = page.split('\n').filter((l) => !isHeader(l));
  const whole = lines.find((l) => normalise(l).includes(q));
  if (whole) return whole;
  const parts = lines.filter((l) => normalise(l).length >= 12 && q.includes(normalise(l)));
  return parts.sort((a, b) => b.length - a.length)[0] ?? null;
}

const wordsOf = (s: string) => new Set(normalise(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4));

/** Where a new paragraph fits best: under the paragraph that shares the most words with the need, or else the first one. */
export function placeFor(page: string, need: string): string | null {
  const lines = page.split('\n').filter((l) => !isHeader(l));
  const paragraphs = lines.filter((l) => l.length >= 60);
  const want = wordsOf(need);
  const shared = (l: string) => [...wordsOf(l)].filter((w) => want.has(w)).length;
  const best = paragraphs.reduce<{ line: string; n: number } | null>((top, l) => {
    const n = shared(l);
    return n > (top?.n ?? 0) ? { line: l, n } : top;
  }, null);
  return best?.line ?? paragraphs[0] ?? lines[0] ?? null;
}

/** The edit a saved copy carries. Null for a copy of the published page. */
export const editOf = (s: { vendors: { pages: { edit?: PageEdit }[] }[] }): PageEdit | null =>
  s.vendors.flatMap((v) => v.pages).find((p) => p.edit)?.edit ?? null;
