import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface GuideStep {
  id: 'slip' | 'edit' | 'evidence' | 'spar';
  title: string;
  hint: string;
  to: string;
}

/** The getting-started route: four stops, each completed by visiting it. */
export const GUIDE: GuideStep[] = [
  { id: 'slip', title: 'Read the routing slip', hint: 'Who stamps the Berlin deal BLOCKED, and on what.', to: '/deals/berlin' },
  { id: 'edit', title: 'Try the two-paragraph edit', hint: 'Flip the copy and watch which stamps change.', to: '/deals/berlin?tab=edit' },
  { id: 'evidence', title: 'Check the evidence', hint: 'Every verdict quotes the page. See how often that holds.', to: '/deals/berlin?tab=evidence' },
  { id: 'spar', title: 'Spar your positioning', hint: 'Five buyer personas push back on one statement.', to: '/spars' },
];

export interface Signup {
  name: string;
  company: string;
  role: string;
  focus: string;
  /** Plan chosen on /pricing; paid plans start a 14-day trial. */
  plan?: string;
  startedAt?: string;
}

interface OnboardingState {
  signup: Signup | null;
  welcomed: boolean;
  guideHidden: boolean;
  done: GuideStep['id'][];
  setSignup: (s: Signup) => void;
  setWelcomed: (v: boolean) => void;
  hideGuide: (v: boolean) => void;
  complete: (id: GuideStep['id']) => void;
  reset: () => void;
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set) => ({
      signup: null,
      welcomed: false,
      guideHidden: false,
      done: [],
      setSignup: (signup) => set({ signup }),
      setWelcomed: (welcomed) => set({ welcomed }),
      hideGuide: (guideHidden) => set({ guideHidden }),
      complete: (id) => set((s) => (s.done.includes(id) ? s : { done: [...s.done, id] })),
      reset: () => set({ welcomed: false, guideHidden: false, done: [] }),
    }),
    { name: 'foil-onboarding-v1', storage: createJSONStorage(() => localStorage) },
  ),
);
