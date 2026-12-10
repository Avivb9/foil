import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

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
}

interface DealsState {
  drafts: DraftDeal[];
  saveDraft: (d: Omit<DraftDeal, 'id' | 'createdAt'>) => DraftDeal;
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
      deleteDraft: (id) => set((s) => ({ drafts: s.drafts.filter((x) => x.id !== id) })),
    }),
    { name: 'foil-deals-v1', storage: createJSONStorage(() => localStorage) },
  ),
);
