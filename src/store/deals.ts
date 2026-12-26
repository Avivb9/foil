import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Panel } from '../../api/_lib/buyers';
import { briefChanged } from '../logic/brief';
import type { TeamMark } from '../logic/team';

export interface DraftRequirement {
  id: string;
  text: string;
  owner: string;
  kind: 'must_have' | 'deal_breaker';
}

export interface LastResult {
  owner: string | null;
  k: number;
  n: number;
}

/** An edit in progress: where on the page, for which need, and the words so far. */
export interface EditDraft {
  need: string;
  url: string;
  at: string;
  how: 'replace' | 'below';
  text: string;
}

export interface DraftDeal {
  id: string;
  name: string;
  buyer: string;
  need: string;
  budget: string;
  statusQuo: string;
  vendors: { name: string; url: string }[];
  requirements: DraftRequirement[];
  createdAt: number;
  /** When the deal or its needs last changed. Runs from before then answered another question. */
  updatedAt?: number;
  /** The latest answer, so the list can show it: who blocks most often, or nobody. */
  last?: LastResult;
  /** The paragraph being written for this page, so a reload never loses it. */
  edit?: EditDraft;
  /** Drafted by Foil and not checked by the user yet. */
  drafted?: boolean;
  /** The buyers as they are now. Added when a test is opened, and never saved with it: they belong to the workspace. */
  buyers?: Panel;
  /** Set while the test is shared with a team. Only src/lib/team.ts writes it. */
  team?: TeamMark;
}

interface DealsState {
  drafts: DraftDeal[];
  saveDraft: (d: Omit<DraftDeal, 'id' | 'createdAt'> & { id?: string }) => DraftDeal;
  updateDraft: (id: string, patch: Omit<DraftDeal, 'id' | 'createdAt' | 'updatedAt'>) => void;
  /** Saves edits to a brief nobody has been asked about yet, so there is no older result to set aside. */
  reviewDraft: (id: string, patch: Partial<Omit<DraftDeal, 'id' | 'createdAt' | 'updatedAt'>>) => void;
  /** Remembers the latest answer. Not an edit, so runs keep counting. */
  noteResult: (id: string, last: LastResult | undefined) => void;
  /** Keeps the paragraph being written. Not a change to the brief, so runs keep counting. */
  noteEdit: (id: string, edit: EditDraft | undefined) => void;
  deleteDraft: (id: string) => void;
}

/** Hard to guess, because a team finds a shared test by its id. */
export const newDealId = () => `d-${Date.now().toString(36)}${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
/** Forms send back everything they were given. The team's mark may have moved on since, so it is not theirs to write. */
const unmarked = <T extends object>(patch: T): T => {
  const { team: _t, ...rest } = patch as T & { team?: TeamMark };
  return rest as T;
};

export const useDeals = create<DealsState>()(
  persist(
    (set) => ({
      drafts: [],
      saveDraft: (d) => {
        const draft = { ...d, id: d.id ?? newDealId(), createdAt: Date.now() };
        set((s) => ({ drafts: [draft, ...s.drafts] }));
        return draft;
      },
      updateDraft: (id, patch) => set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, ...unmarked(patch), updatedAt: briefChanged(x, patch) ? Date.now() : x.updatedAt } : x)) })),
      reviewDraft: (id, patch) => set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, ...unmarked(patch) } : x)) })),
      noteResult: (id, last) => set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, last } : x)) })),
      noteEdit: (id, edit) => set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, edit } : x)) })),
      deleteDraft: (id) => set((s) => ({ drafts: s.drafts.filter((x) => x.id !== id) })),
    }),
    { name: 'foil-deals-v1', storage: createJSONStorage(() => localStorage) },
  ),
);

/** The account's saved tests, plus any made signed out in this browser. */
export function mergeDeals(saved: string, local: string): string {
  try {
    const a = JSON.parse(saved) as { state: Pick<DealsState, 'drafts'> };
    const b = JSON.parse(local) as { state: Pick<DealsState, 'drafts'> };
    const have = new Set(a.state.drafts.map((d) => d.id));
    const extra = (b.state.drafts ?? []).filter((d) => !have.has(d.id));
    return extra.length ? JSON.stringify({ ...a, state: { ...a.state, drafts: [...extra, ...a.state.drafts] } }) : saved;
  } catch {
    return saved;
  }
}
