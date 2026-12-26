// Two people on one page test. What is shared, and what happens when both change it at once.
// Nothing here talks to the server, so every rule can be tested.
import { SEATS, type Panel } from '../../api/_lib/buyers';
import { ROLE } from '../data/committee';
import type { DraftDeal, DraftRequirement } from '../store/deals';
import { briefChanged, nextNeedId } from './brief';

/** The parts of a page test a team works on together. A paragraph being written stays with its writer until it is tested. */
export type SharedDraft = Omit<DraftDeal, 'id' | 'edit' | 'buyers' | 'team'>;

/** On a test that is shared: the version it was last seen in, and what it said then. */
export interface TeamMark {
  rev: number;
  /** Who saved that version, and when. */
  by: string | null;
  byName: string;
  at: string;
  sharedBy: string | null;
  base: SharedDraft;
  /** This was a private test of this person before they shared it, so they keep it when the team ends. */
  own?: boolean;
  /** Not on the server yet. */
  pending?: boolean;
}

/** Two people changed the same thing. The person who saved last keeps their words, and reads the other ones here. */
export interface Clash {
  what: string;
  theirs: string;
}

export const sharedPart = ({ id: _i, edit: _e, buyers: _b, team: _t, ...d }: DraftDeal): SharedDraft => d;

/** The same text for the same content, whatever order the database puts the keys in. */
export const canon = (x: unknown): string =>
  JSON.stringify(x, (_k, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? '';
const same = (a: unknown, b: unknown) => canon(a) === canon(b);

/** True when this browser holds a change the team has not seen. */
export const isDirty = (d: DraftDeal) => !!d.team && (!!d.team.pending || !same(sharedPart(d), d.team.base));

const TEXT = { name: 'the name', buyer: 'who is buying', need: 'what they want to do', budget: 'the budget', statusQuo: 'what they use today' } as const;
const pagesOf = (v: SharedDraft['vendors']) => v.map((x) => `${x.name}: ${x.url}`).join(', ');

/** Puts two people's changes together. Only a change to the same line needs a winner, and then `mine` stays. */
export function mergeDraft(base: SharedDraft, mine: SharedDraft, theirs: SharedDraft, now = Date.now()): { draft: SharedDraft; clashes: Clash[] } {
  const clashes: Clash[] = [];
  const pick = <T>(b: T, m: T, t: T, clash: () => Clash): T => {
    if (same(m, b) || same(m, t)) return t;
    if (!same(t, b)) clashes.push(clash());
    return m;
  };
  const draft: SharedDraft = { ...theirs };
  for (const k of Object.keys(TEXT) as (keyof typeof TEXT)[]) draft[k] = pick(base[k], mine[k], theirs[k], () => ({ what: TEXT[k], theirs: theirs[k] }));
  draft.vendors = pick(base.vendors, mine.vendors, theirs.vendors, () => ({ what: 'the pages', theirs: pagesOf(theirs.vendors) }));

  const find = (d: SharedDraft, id: string) => d.requirements.find((r) => r.id === id);
  const needs: DraftRequirement[] = [];
  const extra: DraftRequirement[] = [];
  for (const id of new Set([...theirs.requirements, ...mine.requirements].map((r) => r.id))) {
    const [b, m, t] = [find(base, id), find(mine, id), find(theirs, id)];
    if (m && t && !b && !same(m, t)) {
      // Both added a need, and both called it R5. Those are two needs.
      needs.push(t);
      extra.push(m);
    } else if (m && t) needs.push(pick(b ?? t, m, t, () => ({ what: `what ${ROLE[t.owner]?.toLowerCase() ?? 'a buyer'} needs`, theirs: t.text })));
    // One of them removed it. It stays gone, unless the other one was working on it.
    else if (m && !same(m, b)) needs.push(m);
    else if (t && !same(t, b)) needs.push(t);
  }
  for (const m of extra) needs.push({ ...m, id: nextNeedId([...needs, ...extra]) });
  draft.requirements = needs;

  draft.last = same(mine.last, base.last) ? theirs.last : mine.last;
  // Once somebody has read the draft and gone on, it is no longer a draft. Theirs stays as they wrote it,
  // or this browser would send back a change that nobody made.
  if (theirs.drafted && !mine.drafted) draft.drafted = mine.drafted;
  if (briefChanged(draft, theirs)) draft.updatedAt = briefChanged(draft, mine) ? now : mine.updatedAt;
  return { draft, clashes };
}

/** The same for the team's five buyers. Each buyer is one thing: two halves of a person make no sense. */
export function mergePanel(base: Panel, mine: Panel, theirs: Panel): { panel: Panel; clashes: Clash[] } {
  const clashes: Clash[] = [];
  const panel: Panel = {};
  for (const role of SEATS) {
    const [b, m, t] = [base[role], mine[role], theirs[role]];
    let won = m;
    if (same(m, b) || same(m, t)) won = t;
    else if (!same(t, b) && t) {
      clashes.push({ what: (ROLE[role] ?? role).toLowerCase(), theirs: [t.who, t.cares, t.no, ...t.always.map((n) => n.text)].join('. ') });
      if (m) won = { ...m, v: Math.max(m.v, t.v) + 1 };
    }
    if (won) panel[role] = won;
  }
  return { panel, clashes };
}

export interface CommentAbout {
  buyer: string;
  need: string;
  /** The need and the result as they read when the comment was written. Both can change later. */
  text: string;
  k: number;
  n: number;
}
export interface TeamComment {
  id: number;
  dealId: string;
  author: string | null;
  name: string;
  body: string;
  about: CommentAbout | null;
  at: string;
  resolvedAt: string | null;
}

export const aboutLine = (a: CommentAbout) => `${ROLE[a.buyer] ?? 'A buyer'} blocked in ${a.k} of ${a.n} on “${a.text}”`;

/** Comments by others since the last one this person was told about. Someone who just joined starts at the newest. */
export function newComments(all: TeamComment[], me: string, seen: number | undefined): { fresh: TeamComment[]; seen: number } {
  const top = all.reduce((m, c) => Math.max(m, c.id), seen ?? 0);
  return { fresh: seen === undefined ? [] : all.filter((c) => c.id > seen && c.author !== me), seen: top };
}

/** Where an invite is kept while the person signs up and confirms their email. */
const KEY = 'foil-invite';
export const isInvite = (t: string | undefined): t is string => !!t && /^[0-9a-f]{64}$/.test(t);
export const saveInvite = (token: string) => {
  try { localStorage.setItem(KEY, token); } catch { /* the link still works */ }
};
export const readInvite = () => {
  try {
    const t = localStorage.getItem(KEY) ?? undefined;
    return isInvite(t) ? t : null;
  } catch { return null; }
};
export const clearInvite = () => {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
};
