import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { briefChanged } from '../logic/brief';

export interface DraftRequirement {
  id: string;
  text: string;
  owner: string;
  kind: 'must_have' | 'deal_breaker';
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
}

interface DealsState {
  drafts: DraftDeal[];
  saveDraft: (d: Omit<DraftDeal, 'id' | 'createdAt'>) => DraftDeal;
  updateDraft: (id: string, patch: Omit<DraftDeal, 'id' | 'createdAt' | 'updatedAt'>) => void;
  deleteDraft: (id: string) => void;
}

export const useDeals = create<DealsState>()(
  persist(
    (set) => ({
      drafts: [],
      saveDraft: (d) => {
        const draft = { ...d, id: `d-${Date.now().toString(36)}`, createdAt: Date.now() };
        set((s) => ({ drafts: [draft, ...s.drafts] }));
        return draft;
      },
      updateDraft: (id, patch) => set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: briefChanged(x, patch) ? Date.now() : x.updatedAt } : x)) })),
      deleteDraft: (id) => set((s) => ({ drafts: s.drafts.filter((x) => x.id !== id) })),
    }),
    { name: 'foil-deals-v1', storage: createJSONStorage(() => localStorage) },
  ),
);
