import { RUNS, TESTS, TRIAL_RUNS } from '../../api/_lib/plans';
import { TEAMS, TEAM_PEOPLE, TEAM_TESTS } from '../logic/flags';
import { PAGE_TEXT } from './pageText';

/**
 * Plans shown on /, /pricing and /start. Proposed launch prices: change them
 * here and every page follows. Set SHOW_PLACEHOLDER_NOTICE to true to label
 * prices as provisional.
 */
export const SHOW_PLACEHOLDER_NOTICE = false;

/** Free trial length on paid plans, in days. No card is collected for a trial. */
export const TRIAL_DAYS = 14;

/** Months charged when billed yearly: 20% off, so 12 months cost 9.6. */
export const ANNUAL_MONTHS_PAID = 9.6;

/** Runs each plan includes per month: the numbers the server enforces. */
export const RUNS_PER_MONTH = RUNS;
/** One draft and 20 runs. */
export const RUNS_PER_FULL_TEST = 21;
const FULL_TESTS = Math.floor(RUNS_PER_MONTH.pmm / RUNS_PER_FULL_TEST);

export type Billing = 'monthly' | 'annual';

export interface Plan {
  id: string;
  name: string;
  /** Monthly price in USD when billed monthly; null = custom. */
  price: number | null;
  unit: string;
  blurb: string;
  runs: string;
  features: string[];
  cta: string;
  featured?: boolean;
  trial?: boolean;
  /** Shown, but cannot be bought yet. */
  soon?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    price: 0,
    unit: 'forever',
    blurb: 'Explore the example and check your positioning.',
    runs: 'Example and positioning checks',
    features: ['A finished example, fully open', 'Quick positioning checks that follow written rules, not AI', 'Rewrites, versions and a score trend', 'Reports to share as a link or a PDF'],
    cta: 'Start free',
  },
  {
    id: 'pmm',
    name: 'Solo',
    price: 10,
    unit: 'per month',
    blurb: 'For one marketer testing their own pages.',
    runs: `${TESTS.pmm} page tests, ${RUNS_PER_MONTH.pmm} runs a month`,
    features: [`Enough runs to test each page in full ${Math.floor(FULL_TESTS / TESTS.pmm)} times a month`, 'Foil drafts the buyer and their needs from your page', 'Test a rewrite before you publish it', 'Change the five buyers, and add objections from deals you lost', 'The same AI buyers on your positioning statement', 'Your page and your competitors’ pages', 'Every answer and quote, to read or download', 'Results you can share as a link or a PDF'],
    cta: 'Start 14 days free',
    featured: true,
    trial: true,
  },
  TEAMS
    ? {
        id: 'team',
        name: 'Team',
        price: 40,
        unit: 'per month',
        blurb: 'For marketing, sales and product working on the same test.',
        runs: `${TEAM_TESTS} shared tests, ${RUNS_PER_MONTH.team.toLocaleString('en-US')} runs a month`,
        features: [`One price for up to ${TEAM_PEOPLE} people. The people you invite pay nothing`, 'Everyone works on the same page tests, and sees changes in a few seconds', 'Comments on each objection, which you mark done when it is fixed', 'One set of five buyers for the whole team', `The free trial includes ${TRIAL_RUNS} runs a month`, 'Everything in Solo'],
        cta: `Start ${TRIAL_DAYS} days free`,
        trial: true,
      }
    : {
        id: 'team',
        name: 'Team',
        price: null,
        unit: '',
        blurb: 'For marketing, sales and product working on the same test.',
        runs: 'Shared workspaces',
        features: ['Not open yet. Solo works for one person today.'],
        cta: 'Coming later',
        soon: true,
      },
  {
    id: 'agency',
    name: 'Agency',
    price: null,
    unit: '',
    blurb: 'For people testing pages for several clients.',
    runs: 'Agreed by email',
    features: ['Tell us how many clients and pages you have'],
    cta: 'Send an email',
  },
];

export function priceFor(p: Plan, billing: Billing): number | null {
  if (p.price === null) return null;
  if (billing === 'monthly' || p.price === 0) return p.price;
  return Math.round((p.price * ANNUAL_MONTHS_PAID) / 12);
}

/** What a yearly plan charges at once. The same sum as in scripts/stripe-setup.mjs. */
export const yearlyTotal = (p: Plan) => Math.round((p.price ?? 0) * ANNUAL_MONTHS_PAID);

export const planById = (id: string | null | undefined) => PLANS.find((p) => p.id === id);

export const BILLING_FAQ = [
  {
    q: 'How does the free trial work?',
    a: `${TEAMS ? 'Solo and Team start' : 'Solo starts'} with ${TRIAL_DAYS} days free. No card. When it ends you pick a plan or stay on Free, and your work stays where it is.`,
  },
  { q: 'Can I cancel anytime?', a: 'Yes. Monthly plans stop at the end of the month you cancel in. Yearly plans run to the end of the year you paid for.' },
  { q: 'What is a run?', a: `Five buyers read every page in a test once, rate every need and reach a decision. A clear result usually takes about 20 runs, and drafting a brief counts as one. Asking the buyers about a positioning statement also counts as one. So ${RUNS_PER_MONTH.pmm} runs cover about ${FULL_TESTS} full tests.` },
  ...(TEAMS
    ? [{ q: 'How does Team work?', a: `One person pays, and invites up to ${TEAM_PEOPLE - 1} others by email. They need a free account, not a plan of their own. Tests you share, and their runs, use the Team plan. Private tests stay with each person. If the Team plan ends, everyone can still open the shared tests, but new runs pause.` }]
    : []),
  { q: 'What happens if I run out of runs?', a: 'Runs pause until next month. You are never charged extra.' },
  { q: 'What happens to my pages?', a: PAGE_TEXT },
];
