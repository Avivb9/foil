// What each plan includes. The site shows these numbers and the server enforces them, so they live in one place.
// Imported by the browser too: nothing here may need the server.

/** Runs a month. */
export const RUNS: Record<string, number> = { free: 0, pmm: 200, team: 1000 };
/** A free trial asks for no card, so it gets the smaller allowance on every plan. */
export const TRIAL_RUNS = 200;

export interface PlanState {
  /** The plan whose limits apply right now. */
  effective: string;
  status: string;
  /** Set once there is a subscription. A trial without one has no card behind it. */
  currentPeriodEnd: string | null;
}

/** On the free trial, with no subscription waiting behind it. */
export const onTrial = (a: PlanState) => a.status === 'trialing' && !a.currentPeriodEnd;
/** Runs this account may use this month. 0 means none. */
export const runLimit = (a: PlanState | null | undefined): number => {
  const most = RUNS[a?.effective ?? 'free'] ?? 0;
  return a && onTrial(a) ? Math.min(most, TRIAL_RUNS) : most;
};
