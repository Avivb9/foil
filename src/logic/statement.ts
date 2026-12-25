import type { StatementRead } from './types';
import type { Tally } from './pageTest';

/** Reads kept with one check. Older ones go first. */
export const MAX_READS = 24;

export interface StatementBuyer {
  id: string;
  stops: Tally;
  was?: Tally;
  /** The version of this buyer that answered, highest last. */
  versions: number[];
  /** One answer that shows the most common verdict: the latest of them. */
  answer: StatementRead['answers'][number];
}

export interface StatementResult {
  reads: StatementRead[];
  buyers: StatementBuyer[];
  /** Set when these answers are about an earlier wording, or came from the buyers before a change. */
  dated: 'statement' | 'buyers' | null;
  /** What the earlier answers, if any, were about. */
  versus: 'statement' | 'buyers' | null;
}

const same = (a: StatementRead, b: { statement: string; buyers: string }) => a.statement === b.statement && a.buyers === b.buyers;
const tally = (reads: StatementRead[], role: string): Tally => {
  const mine = reads.flatMap((r) => r.answers.filter((a) => a.role === role));
  return { k: mine.filter((a) => a.stops).length, n: mine.length };
};

/** The reads that belong with a report on these exact words, from one set of buyers. */
export function readsFor(all: StatementRead[], statement: string): StatementRead[] | undefined {
  const mine = all.filter((r) => r.statement === statement);
  const last = mine.at(-1);
  return last && mine.filter((r) => r.buyers === last.buyers);
}

/** The answers for the wording and the buyers as they are now, next to the latest different ones. */
export function readStatementResult(all: StatementRead[], now: { statement: string; buyers: string }): StatementResult {
  const current = all.filter((r) => same(r, now));
  const other = all.filter((r) => !same(r, now)).at(-1);
  const others = other ? all.filter((r) => same(r, other)) : [];
  const why = (r: StatementRead) => (r.statement === now.statement ? 'buyers' : 'statement') as 'buyers' | 'statement';
  const reads = current.length ? current : others;
  const earlier = current.length ? others : [];
  const roles = [...new Set(reads.flatMap((r) => r.answers.map((a) => a.role)))];
  const buyers = roles
    .map((id) => {
      const stops = tally(reads, id);
      const mine = reads.flatMap((r) => r.answers.filter((a) => a.role === id));
      const often = stops.k > 0;
      return {
        id,
        stops,
        was: earlier.length ? tally(earlier, id) : undefined,
        versions: [...new Set(mine.map((a) => a.buyer))].sort((a, b) => a - b),
        answer: mine.filter((a) => a.stops === often).at(-1)!,
      };
    })
    .sort((a, b) => b.stops.k - a.stops.k);
  return { reads, buyers, dated: current.length || !other ? null : why(other), versus: current.length && other ? why(other) : null };
}
