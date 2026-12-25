import type { DraftRequirement } from '../store/deals';

// Shapes returned by saas_foil_runs (the server stores the full run record).
export type Effective = 'met' | 'not_met' | 'unclear';
export interface RunReq {
  id: string;
  effective: Effective;
  quote: string | null;
  url: string | null;
  citation?: { status: string };
}
export interface RunAgent {
  role: string;
  model?: string;
  citationStats?: { checked: number; verified: number };
  vendors: { vendor: string; fitScore: number; topConcern?: string; requirements: RunReq[] }[];
}
export interface Run {
  id: number;
  snapshotId: string;
  createdAt: string;
  outcome: { result: 'win' | 'no_decision'; vendor?: string; why: string; blockers: { vendor: string; requirement: string; owner: string; effective: Effective }[]; votes: Record<string, string> };
  agents: RunAgent[];
}

/** Runs on one copy of the pages, leaving out any made before the brief last changed: they answered another question. */
export const runsOf = (runs: Run[], snapshotId: string, briefChangedAt?: number) =>
  runs.filter((r) => r.snapshotId === snapshotId && (!briefChangedAt || new Date(r.createdAt).getTime() >= briefChangedAt));

/** A first look. Too few runs to be a result. */
export const QUICK_RUNS = 3;
/** A full test. */
export const FULL_RUNS = 20;
/** Below this many runs the page says so, loudly. */
export const isEarly = (n: number) => n < 10;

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
  /** Shown when there is no quote, or to explain a change. */
  note?: string;
}
export interface BuyerResult {
  id: string;
  blocked: Tally;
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

const blocksOn = (runs: Run[], vendor: string, req: string, owner: string): Tally => ({
  k: runs.filter((r) => r.outcome.blockers.some((b) => b.vendor === vendor && b.requirement === req && b.owner === owner)).length,
  n: runs.length,
});

/** Every buyer who owns a need, most frequent blocker first. */
export function buyersFor(runs: Run[], vendor: string, requirements: DraftRequirement[], previous: Run[] = []): BuyerResult[] {
  return [...new Set(requirements.map((r) => r.owner))]
    .map((owner) => ({
      id: owner,
      blocked: { k: runs.filter((r) => r.outcome.blockers.some((b) => b.vendor === vendor && b.owner === owner)).length, n: runs.length },
      needs: requirements
        .filter((r) => r.owner === owner)
        .map((r) => {
          const ev = blockingEvidence(runs, vendor, r.id, owner);
          const blocked = blocksOn(runs, vendor, r.id, owner);
          return {
            id: r.id,
            text: r.text,
            blocked,
            was: previous.length ? blocksOn(previous, vendor, r.id, owner) : undefined,
            // A need that never blocked has nothing to explain.
            quote: blocked.k ? ev.quote : null,
            note: !blocked.k ? undefined : ev.counts.not_met > ev.counts.unclear ? 'They read the page as not offering this. No single sentence was quoted.' : 'They found no sentence on the page that answers this.',
          };
        })
        .sort((a, b) => b.blocked.k - a.blocked.k),
    }))
    .sort((a, b) => b.blocked.k - a.blocked.k);
}
