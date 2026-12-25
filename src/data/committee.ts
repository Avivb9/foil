import lab from './lab.json';

/**
 * The Berlin sample deal, reshaped for the match report and team sheet. Every number here is
 * read from lab.json (the measured experiment); nothing is typed in by hand.
 */
export type Verdict = 'approved' | 'blocked' | 'no-decision' | 'won';

export interface Desk {
  id: string;
  role: string;
  owns: string;
  req: string | null;
  before: { verdict: Verdict; k: number; n: number };
  after: { verdict: Verdict; k: number; n: number; p: number } | null;
  note: string;
}

export const ROLE: Record<string, string> = {
  security_legal: 'Security & legal',
  champion: 'Champion',
  technical_evaluator: 'Technical evaluator',
  procurement: 'Procurement',
  economic_buyer: 'Economic buyer',
};

/** A buyer's name inside a sentence: "the champion", but "procurement". */
export const theBuyer = (id: string) => `${id in ROLE && !['security_legal', 'procurement'].includes(id) ? 'the ' : ''}${(ROLE[id] ?? id).toLowerCase()}`;

export const REQ_SHORT: Record<string, string> = {
  M1: 'EU data hosting',
  M2: 'Self-serve funnels for PMs',
  M3: 'Works with our Snowflake warehouse',
  D1: 'Predictable pricing',
};

const VENDOR = lab.ab.vendor;
const cell = (req: string) => lab.baseline.matrix.find((m) => m.req === req)!.cells.find((c) => c.vendor === VENDOR)!.blocked;
const row = (label: string) => lab.ab.rows.find((r) => r.label.startsWith(label))!;

const verdictFor = (p: number): Verdict => (p >= 0.5 ? 'blocked' : 'approved');

function desk(req: string, owner: string, abRow: ReturnType<typeof row> | null, note: string): Desk {
  const b = cell(req);
  return {
    id: owner,
    role: ROLE[owner],
    owns: REQ_SHORT[req],
    req,
    before: { verdict: verdictFor(b.p), k: b.k, n: b.n },
    after: abRow ? { verdict: verdictFor(abRow.after.p), k: abRow.after.k, n: abRow.after.n, p: abRow.p } : null,
    note,
  };
}

const tech = row('Technical evaluator');
const proc = row('Procurement');
const win = row('PostHog wins');

export const DESKS: Desk[] = [
  desk('M1', 'security_legal', null, 'Satisfied by the page as published.'),
  desk('M2', 'champion', null, 'Satisfied by the page as published.'),
  desk('M3', 'technical_evaluator', tech, 'One warehouse paragraph moved this buyer.'),
  desk('D1', 'procurement', proc, 'The spending-cap copy made procurement more suspicious, not less.'),
  {
    id: 'economic_buyer',
    role: ROLE.economic_buyer,
    owns: 'Signs or walks',
    req: null,
    before: { verdict: 'no-decision', k: lab.baseline.noDecision.k, n: lab.baseline.noDecision.n },
    // Most runs on the edited page still choose no vendor; PostHog won win.after.k of them.
    after: { verdict: win.after.k / win.after.n >= 0.5 ? 'won' : 'no-decision', k: win.after.n - win.after.k, n: win.after.n, p: win.p },
    note: `Owns the final call. ${VENDOR} won ${win.after.k} of ${win.after.n} edited runs.`,
  },
];

export const SUPPORT = lab.ab.support;
export const VENDOR_NAME = VENDOR;
export const VENDORS = lab.vendors;
export const BRIEF = lab.brief;
export const AB = lab.ab;
export const BASELINE = lab.baseline;
export const RELIABILITY = lab.reliability;
export const JUDGE = lab.judgeEval;
export const TOTALS = lab.totals;

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const fmtP = (p: number) => (p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(p < 0.1 ? 2 : 2)}`);
export const ofN = (k: number, n: number) => `${k} of ${n}`;
