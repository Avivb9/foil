import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface GuideStep {
  id: 'slip' | 'page' | 'evidence' | 'check';
  title: string;
  hint: string;
  to: string;
}

/** Getting started. Each step ticks when it is done, not when its page is opened. */
export const GUIDE: GuideStep[] = [
  { id: 'slip', title: 'Compare the example', hint: 'See who said no to a real pricing page, then what two new paragraphs changed.', to: '/deals/berlin' },
  { id: 'page', title: 'Start your own page test', hint: 'Paste your page address. Foil drafts the buyer and what they need.', to: '/deals/new' },
  { id: 'evidence', title: 'See how the AI is checked', hint: 'Every quote is looked up on the page before it counts.', to: '/deals/berlin?tab=evidence' },
  { id: 'check', title: 'Run a positioning check', hint: 'See where buyers would stop reading one statement about your product.', to: '/positioning/new' },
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
