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
}

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Desk copy',
    price: 0,
    unit: 'forever',
    blurb: 'Read the sample deal and run positioning spars.',
    runs: 'Sample deal + 10 spars a month',
    features: ['The Berlin sample deal, fully explorable', 'Positioning spar with five buyer personas', 'Shareable read-only reports'],
    cta: 'Start free',
  },
  {
    id: 'pmm',
    name: 'Solo PMM',
    price: 10,
    unit: 'per month',
    blurb: 'One marketer testing their own pages before launch.',
    runs: '3 deals · 200 meetings a month',
    features: ['Your deal brief, your competitors', 'Frozen page snapshots with fingerprints', 'A/B one edit against the committee', 'Every quote verified on the page'],
    cta: 'Start 14-day trial',
    featured: true,
    trial: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 40,
    unit: 'per month, up to 10 seats',
    blurb: 'Marketing, sales and product reading the same match report.',
    runs: '10 deals · 1,000 meetings a month',
    features: ['Everything in Solo PMM', 'Ten seats, shared personas', 'Placebo check on every experiment', 'Export runs as JSON or CSV'],
    cta: 'Start 14-day trial',
    trial: true,
  },
  {
    id: 'agency',
    name: 'Agency',
    price: null,
    unit: 'talk to us',
    blurb: 'Running deals for several clients.',
    runs: 'Separate workspaces per client',
    features: ['Everything in Team', 'Client workspaces and white-label reports', 'Your own model keys'],
    cta: 'Get in touch',
  },
];

export function priceFor(p: Plan, billing: Billing): number | null {
  if (p.price === null) return null;
  if (billing === 'monthly' || p.price === 0) return p.price;
  return Math.round((p.price * ANNUAL_MONTHS_PAID) / 12);
}

export const planById = (id: string | null | undefined) => PLANS.find((p) => p.id === id);

export const BILLING_FAQ = [
  {
    q: 'How does the free trial work?',
    a: `Solo PMM and Team start with a ${TRIAL_DAYS}-day trial with every feature on. No card is needed. When it ends you pick a plan or drop to Desk copy, and your deals and runs stay put.`,
  },
  { q: 'Can I cancel anytime?', a: 'Yes. Monthly plans stop at the end of the month you cancel in. Yearly plans run to the end of the year you paid for.' },
  {
    q: 'What is a committee run?',
    a: 'One simulated committee reading every vendor page in a deal once: five desks, every requirement, every quote checked. A clear result usually takes about 20 runs per version of the page.',
  },
  { q: 'What happens if I run out of runs?', a: 'Runs pause until the next month, or until you move up a plan. Nothing is charged as overage.' },
  { q: 'Can I bring my own model keys?', a: 'On Agency. The published experiment ran on free model tiers, so the cost per run is mostly the time it takes, not the tokens.' },
  { q: 'What happens to my pages?', a: 'Foil stores a frozen text snapshot of each page so re-runs compare like for like. Delete a deal and its snapshots go with it.' },
];
