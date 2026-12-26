// What each plan includes. The site shows these numbers and the server enforces them, so they live in one place.
// Imported by the browser too: nothing here may need the server.

/** Runs a month. */
export const RUNS: Record<string, number> = { free: 0, pmm: 200, team: 1000 };
/** Page tests one person can have open at a time. A team's shared tests have a limit of their own. */
export const TESTS: Record<string, number> = { free: 1, pmm: 3, team: 10 };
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
/**
 * Whether someone who picks a plan now still gets the rest of their trial. Stripe needs a trial to end at least
 * 48 hours from now. With less than that left, the first charge is today, and the page has to say so.
 */
export const keepsTrial = (a: { status: string; trialEndsAt: string | null }, now = Date.now()): boolean =>
  a.status === 'trialing' && !!a.trialEndsAt && new Date(a.trialEndsAt).getTime() > now + 49 * 3_600_000;
/** Runs this account may use this month. 0 means none. */
export const runLimit = (a: PlanState | null | undefined): number => {
  const most = RUNS[a?.effective ?? 'free'] ?? 0;
  return a && onTrial(a) ? Math.min(most, TRIAL_RUNS) : most;
};
/** Page tests this account may have open at a time. */
export const testLimit = (a: Pick<PlanState, 'effective'> | null | undefined): number => TESTS[a?.effective ?? 'free'] ?? 1;
