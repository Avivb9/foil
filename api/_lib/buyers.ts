// The five AI buyers as a customer set them up. No imports that need a server: the app and
// the endpoints clean and compare buyers with the same code.
import type { RoleKey } from './agent.js';

export interface BuyerText {
  /** Job and company, such as "CISO at a German bank". */
  who: string;
  cares: string;
  /** What makes this buyer say no. */
  no: string;
}
/** A need this buyer brings to every page test, such as an objection from a lost deal. */
export interface StandingNeed {
  id: string;
  text: string;
  /** What the lost buyer said, word for word. Kept in the workspace, never sent with a run. */
  said?: string;
}
export interface Buyer extends BuyerText {
  /** Goes up by one with every change. The buyer Foil starts you with is version 1. */
  v: number;
  always: StandingNeed[];
}
/** Only buyers that were changed. Everyone else is as Foil ships them. */
export type Panel = Partial<Record<RoleKey, Buyer>>;

export const SEATS: RoleKey[] = ['economic_buyer', 'technical_evaluator', 'champion', 'procurement', 'security_legal'];
export const BUYER_MAX = 300;
export const NEED_MAX = 200;
/** Across all buyers. A brief holds six needs of its own, so a test never asks more than ten. */
export const MAX_STANDING = 4;

/** The panel without what lost buyers said. Those words stay with the workspace: no run needs them. */
export const unsaid = (p: Panel | undefined): Panel | undefined =>
  p && (Object.fromEntries(Object.entries(p).map(([k, b]) => [k, { ...b, always: b.always.map(({ id, text }) => ({ id, text })) }])) as Panel);

/** What each role in agent.ts says, in the three parts a customer can change. */
export const STANDARD: Record<RoleKey, BuyerText> = {
  economic_buyer: {
    who: 'VP who owns the budget and the outcome',
    cares: 'Business impact, total cost over 2 to 3 years, the risk of a failed rollout, and whether this beats doing nothing',
    no: 'Claims that are not backed by proof',
  },
  technical_evaluator: {
    who: 'Staff engineer or data lead who will set this up and maintain it',
    cares: 'How it works, integrations with the tools we have, the data model, performance, and the effort to move',
    no: 'Lock-in, or a page that does not say how it works',
  },
  champion: {
    who: 'Team lead who raised the need and has to sell it inside the company',
    cares: 'Time to a first result, ease of use for the team, and proof to show the boss',
    no: 'A product the team could not use without help',
  },
  procurement: {
    who: 'Procurement manager',
    cares: 'Clear pricing, how the cost grows, contract terms, and whether the vendor will still be here in five years',
    no: 'Pricing that could blow up the budget',
  },
  security_legal: {
    who: 'Security and legal reviewer',
    cares: 'Where data is stored, certifications, data processing terms, and access controls',
    no: 'Missing evidence on a hard requirement, or a claim that would not survive scrutiny',
  },
};

const line = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const sameText = (a: BuyerText, b: BuyerText) => a.who === b.who && a.cares === b.cares && a.no === b.no;
/** True when the AI gets this buyer in the words Foil was measured with. */
export const isStandard = (role: RoleKey, b?: BuyerText) => !b || sameText(b, STANDARD[role]);

/** Keeps the parts a buyer may have, at a safe length. Undefined when nobody was changed. */
export function cleanPanel(raw: unknown): Panel | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Panel = {};
  let room = MAX_STANDING;
  const ids = new Set<string>();
  for (const role of SEATS) {
    const b = (raw as Record<string, Partial<Buyer> | undefined>)[role];
    if (!b || typeof b !== 'object') continue;
    const s = STANDARD[role];
    const text = { who: line(b.who, BUYER_MAX) || s.who, cares: line(b.cares, BUYER_MAX) || s.cares, no: line(b.no, BUYER_MAX) || s.no };
    const always: StandingNeed[] = [];
    // The budget owner has a veto instead of needs of their own.
    for (const n of role !== 'economic_buyer' && Array.isArray(b.always) ? b.always : []) {
      const id = String(n?.id ?? '');
      const need = line(n?.text, NEED_MAX);
      if (!need || !/^A\d{1,4}$/.test(id) || ids.has(id) || room < 1) continue;
      ids.add(id);
      room--;
      always.push({ id, text: need, ...(n.said ? { said: line(n.said, BUYER_MAX) } : {}) });
    }
    const v = Math.min(9999, Math.max(1, Math.floor(Number(b.v)) || 1));
    if (v > 1 || always.length || !isStandard(role, text)) out[role] = { ...text, v, always };
  }
  return Object.keys(out).length ? out : undefined;
}

export const versionOf = (panel: Panel | undefined, role: RoleKey) => panel?.[role]?.v ?? 1;

/** Two panels with the same key ask the same questions in the same voice, whatever their version numbers say. */
export const panelKey = (p: Panel | undefined) => {
  const voices = SEATS.filter((r) => !isStandard(r, p?.[r])).map((r) => [r, p![r]!.who, p![r]!.cares, p![r]!.no]);
  const needs = SEATS.flatMap((r) => (p?.[r]?.always ?? []).map((n) => [n.id, n.text, r]));
  return voices.length || needs.length ? JSON.stringify([voices, needs]) : '';
};
