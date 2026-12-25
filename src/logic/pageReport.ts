import type { PageEdit } from '../../api/_lib/edit';
import { ROLE } from '../data/committee';
import { formatDate } from './format';
import { CALL, isEarly, kOfN, type BuyerResult, type Call, type EditTest, type Need, type Tally } from './pageTest';

/** A page test result as it stood when the report was made. No page text and no single answers, so it stays small. */
export interface PageResultCopy {
  vendor: string;
  n: number;
  vendors: { name: string; chosen: number }[];
  none: number;
  noneWhy?: string;
  buyers: BuyerResult[];
  kinds: Record<string, 'must_have' | 'deal_breaker'>;
  versus?: 'copy' | 'buyers';
  /** One line under a buyer who was changed. */
  versions: Record<string, string>;
  /** When the pages were read. */
  readAt: string;
  pages: { vendor: string; url: string }[];
  brief: { buyer: string; need: string; budget: string; statusQuo: string };
  edit?: { how: PageEdit['how']; at: string; text: string; need: string; owner: string; before: Tally; after: Tally; call: Call };
  /** What an empty paragraph did, when that check was run. */
  filler?: { before: Tally; after: Tally; call: Call };
  models: string[];
  checked: number;
  verified: number;
}

export interface PageReport {
  id: string;
  dealId: string;
  title: string;
  createdAt: string;
  createdBy: string;
  result: PageResultCopy;
}

export const editForReport = (t: EditTest | null): PageResultCopy['edit'] =>
  t && t.after.n > 0 ? { how: t.edit.how, at: t.edit.at, text: t.edit.text, need: t.need, owner: t.edit.owner, before: t.before, after: t.after, call: t.call } : undefined;

/** The answer in one sentence. */
export function headline(r: PageResultCopy): string {
  const top = r.buyers[0];
  const runs = r.n === 1 ? 'run' : 'runs';
  return top?.blocked.k ? `${ROLE[top.id] ?? top.id} blocks ${r.vendor} in ${kOfN(top.blocked)} ${runs}.` : `No buyer blocks ${r.vendor} in ${r.n === 1 ? 'this run' : 'these runs'}.`;
}

// ── A report that arrives in a link was written by a stranger, so every field is checked and cut to size. ──

type Raw = Record<string, unknown>;
const obj = (x: unknown): Raw => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Raw) : {});
const arr = (x: unknown, max: number): unknown[] => (Array.isArray(x) ? x.slice(0, max) : []);
export const str = (x: unknown, max = 300) => (typeof x === 'string' ? x.slice(0, max) : '');
const int = (x: unknown, max = 5000) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.floor(x))) : 0);
const tally = (x: unknown): Tally => {
  const n = int(obj(x).n);
  return { k: Math.min(n, int(obj(x).k)), n };
};
const date = (x: unknown) => (Number.isNaN(Date.parse(str(x, 40))) ? new Date(0).toISOString() : str(x, 40));

const need = (x: unknown): Need => {
  const q = obj(x);
  const quote = obj(q.quote);
  return {
    id: str(q.id, 10),
    text: str(q.text),
    blocked: tally(q.blocked),
    was: q.was ? tally(q.was) : undefined,
    quote: str(quote.text) ? { text: str(quote.text, 600), url: str(quote.url) || null } : null,
    note: str(q.note) || undefined,
  };
};

/** Null when there is no result in it. */
export function cleanPageReport(raw: unknown): PageReport | null {
  const r = obj(raw);
  const x = obj(r.result);
  const vendor = str(x.vendor, 80);
  const n = int(x.n);
  if (!vendor || !n) return null;
  const brief = obj(x.brief);
  const e = obj(x.edit);
  const f = obj(x.filler);
  const callOf = (v: unknown) => (Object.keys(CALL) as Call[]).find((c) => c === v);
  const call = callOf(e.call);
  const fillerCall = callOf(f.call);
  return {
    id: str(r.id, 40),
    dealId: '',
    title: str(r.title, 160) || `${vendor} page test`,
    createdAt: date(r.createdAt),
    createdBy: str(r.createdBy, 80),
    result: {
      vendor,
      n,
      vendors: arr(x.vendors, 6).map((v) => ({ name: str(obj(v).name, 80), chosen: int(obj(v).chosen) })),
      none: int(x.none),
      noneWhy: str(x.noneWhy, 120) || undefined,
      buyers: arr(x.buyers, 5).map((b) => {
        const y = obj(b);
        return { id: str(y.id, 40), blocked: tally(y.blocked), was: y.was ? tally(y.was) : undefined, needs: arr(y.needs, 12).map(need) };
      }),
      kinds: Object.fromEntries(Object.entries(obj(x.kinds)).slice(0, 40).map(([k, v]) => [k, v === 'deal_breaker' ? 'deal_breaker' : 'must_have'])),
      versus: x.versus === 'buyers' || x.versus === 'copy' ? x.versus : undefined,
      versions: Object.fromEntries(Object.entries(obj(x.versions)).slice(0, 5).map(([k, v]) => [k, str(v, 80)])),
      readAt: date(x.readAt),
      pages: arr(x.pages, 12).map((p) => ({ vendor: str(obj(p).vendor, 80), url: str(obj(p).url) })),
      brief: { buyer: str(brief.buyer), need: str(brief.need, 600), budget: str(brief.budget), statusQuo: str(brief.statusQuo) },
      edit: call && str(e.text) ? { how: e.how === 'below' ? 'below' : 'replace', at: str(e.at, 1200), text: str(e.text, 1200), need: str(e.need), owner: str(e.owner, 40), before: tally(e.before), after: tally(e.after), call } : undefined,
      filler: fillerCall && { before: tally(f.before), after: tally(f.after), call: fillerCall },
      models: arr(x.models, 4).map((m) => str(m, 60)),
      checked: int(x.checked, 1e6),
      verified: int(x.verified, 1e6),
    },
  };
}

export function pageReportToMarkdown(r: PageReport): string {
  const x = r.result;
  const lines = [`# ${r.title}`, '', `*${x.vendor} · ${x.n} ${x.n === 1 ? 'run' : 'runs'} · pages read ${formatDate(x.readAt)} · prepared by ${r.createdBy} in Foil*`, '', `## ${headline(x)}`, ''];
  if (isEarly(x.n)) lines.push('Early read, not a result yet.', '');
  lines.push(`Who the buyers chose: ${x.vendors.map((v) => `${v.name} ${v.chosen}`).join(', ')}, no vendor ${x.none}.`, '', '| Buyer | Blocks in | Need | The sentence behind it |', '|---|---:|---|---|');
  const cell = (s: string) => s.replace(/\|/g, '/').replace(/\s+/g, ' ');
  for (const b of x.buyers)
    for (const q of b.needs) lines.push(`| ${ROLE[b.id] ?? b.id} | ${kOfN(q.blocked)} | ${cell(q.text)} | ${q.quote ? `“${cell(q.quote.text)}”` : cell(q.note ?? (q.blocked.k ? 'None found' : 'Does not block'))} |`);
  if (x.edit)
    lines.push('', '## A paragraph tested before publishing', '', `${ROLE[x.edit.owner] ?? x.edit.owner}, on “${x.edit.need}”: blocked in ${kOfN(x.edit.before)} before, ${kOfN(x.edit.after)} with the new paragraph. ${CALL[x.edit.call]}.`, '', `> ${x.edit.text}`);
  lines.push('', '## The deal', '', `- Who buys: ${x.brief.buyer}`, `- What they need: ${x.brief.need}`);
  if (x.brief.budget) lines.push(`- Budget: ${x.brief.budget}`);
  if (x.brief.statusQuo) lines.push(`- What they use today: ${x.brief.statusQuo}`);
  lines.push('', '## Pages the buyers read', '', ...x.pages.map((p) => `- ${p.vendor}: ${p.url}`), '', 'The buyers are AI. They show where a page leaves a buyer without an answer. They do not predict what a real buyer will do.');
  return lines.join('\n');
}
