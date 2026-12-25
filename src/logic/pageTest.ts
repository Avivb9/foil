import { versionOf } from '../../api/_lib/buyers';
import { briefKey, isStanding, toBrief } from '../../api/_lib/brief';
import type { RoleKey } from '../../api/_lib/agent';
import { editOf, type PageEdit } from '../../api/_lib/edit';
import { fisher } from '../../api/_lib/stats';
import type { DraftDeal, DraftRequirement } from '../store/deals';

// Shapes returned by saas_foil_runs (the server stores the full run record).
export type Effective = 'met' | 'not_met' | 'unclear';
export interface RunReq {
  id: string;
  effective: Effective;
  /** What the buyer said before code looked the quote up. */
  status?: Effective;
  quote: string | null;
  url: string | null;
  note?: string;
  citation?: { status: string };
}
export interface RunAgent {
  role: string;
  model?: string;
  promptVersion?: string;
  citationStats?: { checked: number; verified: number };
  vendors: { vendor: string; fitScore: number; topConcern?: string; requirements: RunReq[] }[];
}
export interface Run {
  id: number;
  snapshotId: string;
  createdAt: string;
  /** The brief the buyers were given. */
  brief?: Parameters<typeof briefKey>[0];
  outcome: { result: 'win' | 'no_decision'; vendor?: string; why: string; blockers: { vendor: string; requirement: string; owner: string; effective: Effective }[]; votes: Record<string, string> };
  agents: RunAgent[];
}

/** The text of every page, saved once, so all runs of a test read the same words. */
export interface SavedCopy {
  id: string;
  createdAt: string;
  vendors: { name: string; pages: { url: string; chars: number; text?: string; error?: string; edit?: PageEdit }[] }[];
}
/** Copies of what is really on the web. Copies with an unpublished edit are kept apart from these. */
export const publishedOnly = (copies: SavedCopy[]) => copies.filter((c) => !editOf(c));

/** True when this run answered the brief as it reads now. Change a need back, and its older runs count again. */
const answers = (r: Run, deal: DraftDeal, key: string) =>
  r.brief ? briefKey(r.brief) === key : !deal.buyers && (!deal.updatedAt || new Date(r.createdAt).getTime() >= deal.updatedAt);

/** Runs on one copy of the pages, leaving out any that answered an older brief. */
export const runsOf = (runs: Run[], snapshotId: string, deal: DraftDeal) => {
  const key = briefKey(toBrief(deal.id, deal));
  return runs.filter((r) => r.snapshotId === snapshotId && answers(r, deal, key));
};

/** Runs on the last earlier copy that can be compared: same brief, and your page under the same name. */
export function earlierRuns(runs: Run[], snapshots: { id: string; vendors: { name: string }[] }[], deal: DraftDeal): Run[] {
  for (const s of snapshots.slice(0, -1).reverse()) {
    if (!s.vendors.some((v) => v.name === deal.vendors[0]?.name)) continue;
    const found = runsOf(runs, s.id, deal);
    if (found.length) return found;
  }
  return [];
}

/** Everything the buyers are asked: the needs in the brief, then the ones a buyer brings to every test. */
export const askedIn = (deal: DraftDeal): DraftRequirement[] => toBrief(deal.id, deal).requirements.map(({ id, text, owner, kind }) => ({ id, text, owner, kind }));

/** The brief of one test on its own, without the buyers who read it. */
const testKey = (b: Parameters<typeof briefKey>[0]) => briefKey({ ...b, buyers: undefined, requirements: b.requirements.filter((r) => !isStanding(r.id)) });
const lastAt = (runs: Run[]) => Math.max(0, ...runs.map((r) => new Date(r.createdAt).getTime()));

/** The answer to show for a copy, and what to hold it against. */
export interface Shown {
  runs: Run[];
  /** The needs these runs were asked about. */
  asked: DraftRequirement[];
  previous: Run[];
  /** What changed since `previous`: your page, or your buyers. */
  versus: 'copy' | 'buyers' | null;
  /** These runs come from before the buyers were changed. Nobody has asked the new ones yet. */
  dated: boolean;
}

export function resultOn(runs: Run[], copies: { id: string; vendors: { name: string }[] }[], deal: DraftDeal): Shown {
  const copy = copies.at(-1);
  const asked = askedIn(deal);
  if (!copy) return { runs: [], asked, previous: [], versus: null, dated: false };
  const now = runsOf(runs, copy.id, deal);
  // The same test on the same copy, read by the buyers as they were before.
  const key = testKey(toBrief(deal.id, deal));
  const groups = new Map<string, Run[]>();
  for (const r of runs)
    if (r.snapshotId === copy.id && r.brief && !now.includes(r) && testKey(r.brief) === key) {
      const k = briefKey(r.brief);
      groups.set(k, [...(groups.get(k) ?? []), r]);
    }
  const before = [...groups.values()].sort((a, b) => lastAt(b) - lastAt(a))[0] ?? [];
  if (!now.length && before.length) {
    const was = before[0].brief!.requirements.map(({ id, text, owner, kind }) => ({ id, text, owner, kind }));
    return { runs: before, asked: was, previous: [], versus: null, dated: true };
  }
  const older = earlierRuns(runs, copies, deal);
  const byBuyers = before.length > 0 && lastAt(before) > lastAt(older);
  const previous = byBuyers ? before : older;
  return { runs: now, asked, previous, versus: previous.length ? (byBuyers ? 'buyers' : 'copy') : null, dated: false };
}

/** Which version of a buyer gave these answers. Runs with the same words count together, so there can be more than one. */
export const versionsIn = (runs: Run[], role: string): number[] => [...new Set(runs.map((r) => versionOf(r.brief?.buyers, role as RoleKey)))].sort((a, b) => a - b);

/** A first look. Too few runs to be a result. */
export const QUICK_RUNS = 3;
/** A full test. */
export const FULL_RUNS = 20;
/** The first look at an edit. */
export const EDIT_RUNS = 5;
/** Below this many runs the page says so, loudly. */
export const ENOUGH_RUNS = 10;
export const isEarly = (n: number) => n < ENOUGH_RUNS;

/** 95% Wilson interval, in whole percent: where the true share plausibly sits. */
export function likelyRange({ k, n }: Tally): { lo: number; hi: number } {
  if (!n) return { lo: 0, hi: 100 };
  const z2 = 1.96 ** 2;
  const p = k / n;
  const mid = p + z2 / (2 * n);
  const half = 1.96 * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n));
  const at = (x: number) => Math.min(100, Math.max(0, Math.round((x / (1 + z2 / n)) * 100)));
  return { lo: at(mid - half), hi: at(mid + half) };
}

export type Call = 'early' | 'close' | 'better' | 'worse';
export const CALL: Record<Call, string> = { early: 'Too early to call', close: 'Too close to call', better: 'Clear change', worse: 'Clear change for the worse' };

/**
 * Is the difference between two batches more than luck? Between 10 and 20 runs only a very
 * large difference counts, because looking again after every few runs makes a lucky one likelier.
 */
export function callIt(before: Tally, after: Tally): Call {
  const n = Math.min(before.n, after.n);
  if (n < ENOUGH_RUNS) return 'early';
  if (fisher(before.k, before.n, after.k, after.n) >= (n < FULL_RUNS ? 0.01 : 0.05)) return 'close';
  return rate(after) < rate(before) ? 'better' : 'worse';
}

/** What stands behind a result: which model answered, and how many quotes were found on the page. */
export function method(runs: Run[]) {
  const agents = runs.flatMap((r) => r.agents);
  return {
    models: [...new Set(agents.map((a) => a.model).filter((m): m is string => !!m))],
    checked: agents.reduce((s, a) => s + (a.citationStats?.checked ?? 0), 0),
    verified: agents.reduce((s, a) => s + (a.citationStats?.verified ?? 0), 0),
  };
}

export interface Tally {
  k: number;
  n: number;
}
export interface Quote {
  text: string;
  url: string | null;
}
/** One need a buyer owns, and how often the page failed it. */
export interface Need {
  id: string;
  text: string;
  blocked: Tally;
  was?: Tally;
  quote?: Quote | null;
  /** What the reader should know besides the quote: why there is none, or what changed. */
  note?: string;
}
export interface BuyerResult {
  id: string;
  blocked: Tally;
  /** The same count on the earlier copy, when there is one. */
  was?: Tally;
  needs: Need[];
}

export const share = (t: Tally) => (t.n ? Math.round((t.k / t.n) * 100) : 0);
export const kOfN = (t: Tally) => `${t.k} of ${t.n}`;

export function summarise(runs: Run[]) {
  const n = runs.length;
  const wins = new Map<string, number>();
  let none = 0;
  const why = new Map<string, number>();
  const blockers = new Map<string, { vendor: string; requirement: string; owner: string; count: number }>();
  for (const r of runs) {
    if (r.outcome.result === 'win' && r.outcome.vendor) wins.set(r.outcome.vendor, (wins.get(r.outcome.vendor) ?? 0) + 1);
    else {
      none++;
      why.set(r.outcome.why, (why.get(r.outcome.why) ?? 0) + 1);
    }
    const seen = new Set<string>();
    for (const b of r.outcome.blockers) {
      const k = `${b.vendor}|${b.requirement}|${b.owner}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const cur = blockers.get(k) ?? { vendor: b.vendor, requirement: b.requirement, owner: b.owner, count: 0 };
      cur.count++;
      blockers.set(k, cur);
    }
  }
  const topWhy = [...why.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  return { n, wins, none, topWhy, blockers: [...blockers.values()].sort((a, b) => b.count - a.count) };
}

/**
 * The checked sentence a buyer pointed to when they said no. Only the buyer who owns the
 * need counts, and only verdicts that block: a sentence that satisfied someone is not a reason.
 */
export function blockingEvidence(runs: Run[], vendor: string, req: string, owner: string) {
  const counts = { not_met: 0, unclear: 0 };
  const quotes = new Map<string, Quote & { count: number }>();
  for (const r of runs)
    for (const a of r.agents)
      if (a.role === owner)
        for (const v of a.vendors)
          if (v.vendor === vendor)
            for (const q of v.requirements) {
              if (q.id !== req || q.effective === 'met') continue;
              counts[q.effective]++;
              if (!q.quote || !q.citation?.status?.startsWith('verified')) continue;
              const cur = quotes.get(q.quote) ?? { text: q.quote, url: q.url, count: 0 };
              cur.count++;
              quotes.set(q.quote, cur);
            }
  const top = [...quotes.values()].sort((a, b) => b.count - a.count)[0];
  const quote: Quote | null = top ? { text: top.text, url: top.url } : null;
  return { counts, quote };
}

const ownerBlocks = (runs: Run[], vendor: string, owner: string): Tally => ({
  k: runs.filter((r) => r.outcome.blockers.some((b) => b.vendor === vendor && b.owner === owner)).length,
  n: runs.length,
});
const rate = (t: Tally) => (t.n ? t.k / t.n : 0);
const shift = (b: BuyerResult) => (b.was ? Math.abs(rate(b.blocked) - rate(b.was)) : 0);

/** The buyer whose answer moved most since the earlier copy. Null when nobody moved, undefined when there is nothing to compare. */
export function biggestMove(buyers: BuyerResult[]): BuyerResult | null | undefined {
  if (!buyers.some((b) => b.was)) return undefined;
  const top = [...buyers].sort((a, b) => shift(b) - shift(a))[0];
  return top && shift(top) > 0 ? top : null;
}

const blocksOn = (runs: Run[], vendor: string, req: string, owner: string): Tally => ({
  k: runs.filter((r) => r.outcome.blockers.some((b) => b.vendor === vendor && b.requirement === req && b.owner === owner)).length,
  n: runs.length,
});

/** False when the need is new: a buyer who was never asked did not say yes. */
const wasAsked = (previous: Run[], need: DraftRequirement) => previous.length > 0 && previous.every((r) => !r.brief || r.brief.requirements.some((q) => q.id === need.id && q.text === need.text));

/** Every buyer who owns a need, most frequent blocker first, then the one whose answer moved most. */
export function buyersFor(runs: Run[], vendor: string, requirements: DraftRequirement[], previous: Run[] = []): BuyerResult[] {
  return [...new Set(requirements.map((r) => r.owner))]
    .map((owner) => ({
      id: owner,
      blocked: ownerBlocks(runs, vendor, owner),
      was: previous.length ? ownerBlocks(previous, vendor, owner) : undefined,
      needs: requirements
        .filter((r) => r.owner === owner)
        .map((r) => {
          const ev = blockingEvidence(runs, vendor, r.id, owner);
          const blocked = blocksOn(runs, vendor, r.id, owner);
          return {
            id: r.id,
            text: r.text,
            blocked,
            was: wasAsked(previous, r) ? blocksOn(previous, vendor, r.id, owner) : undefined,
            // A need that never blocked has nothing to explain.
            quote: blocked.k ? ev.quote : null,
            note: !blocked.k || ev.quote ? undefined : ev.counts.not_met > ev.counts.unclear ? 'They read the page as not offering this. No single sentence was quoted.' : 'They found no sentence on the page that answers this.',
          };
        })
        .sort((a, b) => b.blocked.k - a.blocked.k),
    }))
    .sort((a, b) => b.blocked.k - a.blocked.k || shift(b) - shift(a));
}

/** One unpublished edit next to the published page it came from. */
export interface EditTest {
  id: string;
  edit: PageEdit;
  need: string;
  before: Tally;
  after: Tally;
  call: Call;
  /** Why the buyer still says no, when they do. */
  still: Need | null;
  /** Another need the same buyer still blocks on. */
  also: Need | null;
  /** Buyers the edit clearly made worse. */
  harmed: BuyerResult[];
  /** Everyone, before and after. */
  buyers: BuyerResult[];
}

/** The edits made on one published copy, newest first, or its filler checks. An edit for a need that is gone from the brief is left out. */
export function editTests(copies: SavedCopy[], runs: Run[], base: SavedCopy, deal: DraftDeal, filler = false): EditTest[] {
  const vendor = deal.vendors[0]?.name ?? '';
  const published = runsOf(runs, base.id, deal);
  const asked = askedIn(deal);
  return copies
    .flatMap((c) => {
      const edit = editOf(c);
      const need = asked.find((r) => r.id === edit?.need && r.owner === edit.owner);
      if (!edit || !need || edit.of !== base.id || !!edit.filler !== filler) return [];
      const buyers = buyersFor(runsOf(runs, c.id, deal), vendor, asked, published);
      const own = buyers.find((b) => b.id === edit.owner)?.needs ?? [];
      const target = own.find((x) => x.id === edit.need);
      if (!target) return [];
      const before = target.was ?? { k: 0, n: 0 };
      return [
        {
          id: c.id,
          edit,
          need: need.text,
          before,
          after: target.blocked,
          call: callIt(before, target.blocked),
          still: target.blocked.k ? target : null,
          also: own.find((x) => x.id !== edit.need && x.blocked.k > 0) ?? null,
          harmed: buyers.filter((b) => b.id !== edit.owner && b.was && callIt(b.was, b.blocked) === 'worse'),
          buyers,
        },
      ];
    })
    .reverse();
}

/** How many runs each side still needs before the difference can be called, and then for a full test. */
export function runsToCall(before: Tally, after: Tally): { goal: number; before: number; after: number } | null {
  const n = Math.min(before.n, after.n);
  const goal = n < ENOUGH_RUNS ? ENOUGH_RUNS : FULL_RUNS;
  const need = { goal, before: Math.max(0, goal - before.n), after: Math.max(0, goal - after.n) };
  return need.before + need.after ? need : null;
}

/** Both sides take turns, so a slow or busy minute falls on each of them. */
export function inTurns(a: { id: string; n: number }, b: { id: string; n: number }): string[] {
  const out: string[] = [];
  for (let i = 0; i < Math.max(a.n, b.n); i++) {
    if (i < a.n) out.push(a.id);
    if (i < b.n) out.push(b.id);
  }
  return out;
}
