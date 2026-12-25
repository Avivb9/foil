import type { DraftRequirement } from '../store/deals';
import type { Effective, Quote, Run } from './pageTest';

/** One answer, and every run that gave it. */
export interface Answer {
  verdict: Effective;
  /** A yes that lost its quote: the buyer said yes, and code could not find the sentence on the page. */
  downgraded: boolean;
  blocks: boolean;
  quote: Quote | null;
  /** Was the sentence found on the saved page? */
  found: boolean;
  note: string;
  /** Run numbers, counted from the first run on this copy. */
  runs: number[];
}
export interface NeedAnswers extends DraftRequirement {
  answers: Answer[];
}

/** Every answer one buyer gave about one vendor, need by need. The same answer with the same quote is shown once, with its runs. */
export function answersOf(runs: Run[], vendor: string, role: string, asked: DraftRequirement[]): NeedAnswers[] {
  const inOrder = [...runs].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime() || a.id - b.id);
  return asked
    .map((need) => {
      const seen = new Map<string, Answer>();
      inOrder.forEach((r, i) => {
        const q = r.agents.find((a) => a.role === role)?.vendors.find((v) => v.vendor === vendor)?.requirements.find((x) => x.id === need.id);
        if (!q) return;
        const blocks = r.outcome.blockers.some((b) => b.vendor === vendor && b.requirement === need.id && b.owner === role);
        const key = `${q.effective}|${q.status ?? ''}|${blocks}|${q.quote ?? ''}`;
        const was = seen.get(key);
        if (was) was.runs.push(i + 1);
        else
          seen.set(key, {
            verdict: q.effective,
            downgraded: q.status === 'met' && q.effective !== 'met',
            blocks,
            quote: q.quote ? { text: q.quote, url: q.url } : null,
            found: !!q.citation?.status?.startsWith('verified'),
            note: q.note ?? '',
            runs: [i + 1],
          });
      });
      return { ...need, answers: [...seen.values()].sort((a, b) => Number(b.blocks) - Number(a.blocks) || b.runs.length - a.runs.length) };
    })
    .filter((n) => n.answers.length > 0);
}

/** What an answer means, in the words of the need. */
export const verdictLabel = (kind: DraftRequirement['kind'], v: Effective) =>
  kind === 'deal_breaker' ? { met: 'Not a problem', not_met: 'Deal-breaker found', unclear: 'The page does not say' }[v] : { met: 'Yes', not_met: 'No', unclear: 'The page does not say' }[v];

/** 1, 2, 3, 5 becomes "Runs 1 to 3 and 5". */
export function runList(runs: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < runs.length; ) {
    let j = i;
    while (runs[j + 1] === runs[j] + 1) j++;
    if (j - i >= 2) parts.push(`${runs[i]} to ${runs[j]}`);
    else parts.push(...runs.slice(i, j + 1).map(String));
    i = j + 1;
  }
  return `${runs.length === 1 ? 'Run' : 'Runs'} ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}`;
}
