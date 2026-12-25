// The brief as the buyers read it. No imports that need a server: the app uses the same
// code to tell which saved runs answered the brief that is on screen now.
import type { DealBrief, Requirement, RoleKey } from './agent.js';
import { SEATS, cleanPanel, isStandard, type Panel } from './buyers.js';

const STOP = new Set(['with', 'that', 'this', 'from', 'have', 'than', 'they', 'their', 'into', 'more', 'less', 'your', 'about', 'should', 'must', 'without']);

export interface DraftBrief {
  name?: string;
  buyer?: string;
  need?: string;
  budget?: string;
  statusQuo?: string;
  stack?: string[];
  requirements?: { id?: string; text?: string; owner?: string; kind?: string }[];
  /** The buyers the customer changed. */
  buyers?: Panel;
}

const termsOf = (text: string) => [...new Set(text.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length >= 4 && !STOP.has(w)))];

/** Turns the brief the customer wrote into the shape the agents read. */
export function toBrief(dealId: string, d: DraftBrief): DealBrief {
  const reqs: Requirement[] = (Array.isArray(d.requirements) ? d.requirements : [])
    .filter((r) => r?.text && String(r.text).trim())
    .slice(0, 8)
    .map((r, i) => {
      const text = String(r.text).trim().slice(0, 200);
      const owner = SEATS.find((x) => x === r.owner) ?? 'champion';
      return { id: String(r.id || `R${i + 1}`).slice(0, 8), kind: r.kind === 'deal_breaker' ? ('deal_breaker' as const) : ('must_have' as const), text, owner, terms: termsOf(text) };
    });
  const buyers = cleanPanel(d.buyers);
  const standing = SEATS.flatMap((owner) => (buyers?.[owner]?.always ?? []).map((n): Requirement => ({ id: n.id, kind: 'must_have', text: n.text, owner, terms: termsOf(n.text) })));
  const s = (v: unknown, fallback: string) => String(v ?? '').trim().slice(0, 300) || fallback;
  return {
    id: dealId,
    buyer: s(d.buyer, 'A B2B company evaluating vendors'),
    need: s(d.need, 'Not stated'),
    stack: (Array.isArray(d.stack) ? d.stack : []).map(String).slice(0, 8),
    budget: s(d.budget, 'Not stated'),
    statusQuo: s(d.statusQuo, 'Keep the current approach'),
    requirements: [...reqs, ...standing],
    ...(buyers ? { buyers } : {}),
  };
}

/** Needs that came from a lost deal, and not from the brief of one test. */
export const isStanding = (id: string) => /^A\d+$/.test(id);

/** Two briefs with the same key put the same question to the buyers. */
export const briefKey = (b: Pick<DealBrief, 'buyer' | 'need' | 'budget' | 'statusQuo' | 'requirements' | 'buyers'>) => {
  // Version numbers are left out: change a buyer back, and the older runs count again.
  const voices = SEATS.filter((r: RoleKey) => !isStandard(r, b.buyers?.[r])).map((r) => [r, b.buyers![r]!.who, b.buyers![r]!.cares, b.buyers![r]!.no]);
  return JSON.stringify([b.buyer, b.need, b.budget, b.statusQuo, b.requirements.map((r) => [r.id, r.text, r.owner, r.kind]), ...(voices.length ? [voices] : [])]);
};
