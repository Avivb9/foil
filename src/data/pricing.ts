/**
 * Plan structure for the pricing page. PRICES ARE PLACEHOLDERS: set real
 * numbers before launch, then turn SHOW_PLACEHOLDER_NOTICE off.
 */
export const SHOW_PLACEHOLDER_NOTICE = true;

export interface Plan {
  id: string;
  name: string;
  price: number | null;
  unit: string;
  blurb: string;
  runs: string;
  features: string[];
  cta: string;
  featured?: boolean;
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
    price: 49,
    unit: 'per month',
    blurb: 'One marketer testing their own pages before launch.',
    runs: '3 deals · 200 committee runs a month',
    features: ['Your deal brief, your competitors', 'Frozen page snapshots with fingerprints', 'A/B one edit against the committee', 'Every quote verified on the page'],
    cta: 'Start free, upgrade later',
    featured: true,
  },
  {
    id: 'team',
    name: 'Team',
    price: 149,
    unit: 'per month',
    blurb: 'Marketing, sales and product reading the same slip.',
    runs: '10 deals · 1,000 committee runs a month',
    features: ['Everything in Solo PMM', 'Five seats, shared personas', 'Placebo check on every experiment', 'Export runs as JSON or CSV'],
    cta: 'Start free, upgrade later',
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
