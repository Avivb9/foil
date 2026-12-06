// Starting points for the Live page, so nobody starts from a blank page.
export type RoleKey = 'economic_buyer' | 'technical_evaluator' | 'champion' | 'procurement' | 'security_legal';

export interface LiveRequirement {
  id: string;
  kind: 'must_have' | 'deal_breaker';
  text: string;
  owner: RoleKey;
  terms: string[];
}
export interface LiveBrief {
  id: string;
  buyer: string;
  need: string;
  stack: string[];
  budget: string;
  statusQuo: string;
  requirements: LiveRequirement[];
}
export interface LiveVendorInput {
  name: string;
  urls: string[];
  text?: string;
}
export interface LiveTemplate {
  key: string;
  label: string;
  blurb: string;
  mode: 'live' | 'replay';
  replayId?: string;
  brief: LiveBrief;
  vendors: LiveVendorInput[];
}

export const ROLE_LABEL: Record<RoleKey, string> = {
  economic_buyer: 'Economic buyer',
  technical_evaluator: 'Technical evaluator',
  champion: 'Champion',
  procurement: 'Procurement',
  security_legal: 'Security & legal',
};
export const ROLE_ORDER: RoleKey[] = ['economic_buyer', 'technical_evaluator', 'champion', 'procurement', 'security_legal'];

export const TEMPLATES: LiveTemplate[] = [
  {
    key: 'work-management',
    label: 'monday.com vs Asana vs ClickUp',
    blurb: 'An enterprise buys one work platform for marketing, product and ops. Runs live on today’s pages.',
    mode: 'live',
    brief: {
      id: 'work-management-enterprise',
      buyer: 'Global B2B software company, ~1,500 employees; marketing, product and ops each use different tools today',
      need: 'One platform to plan and run cross-team launches and campaigns, with AI that does real work, not only chat',
      stack: ['Salesforce', 'Slack', 'Google Workspace', 'Okta'],
      budget: 'Around $150k per year; the CFO wants cost to grow predictably as more teams join',
      statusQuo: 'Spreadsheets, Jira for R&D, and a different project tool in every team',
      requirements: [
        {
          id: 'M1',
          kind: 'must_have',
          text: 'AI agents that complete multi-step work across projects, not only answer questions',
          owner: 'champion',
          terms: ['ai', 'agents', 'agent', 'automate', 'automations', 'workflows', 'ai teammates', 'autopilot', 'assistant'],
        },
        {
          id: 'M2',
          kind: 'must_have',
          text: 'Native integrations with Salesforce and Slack',
          owner: 'technical_evaluator',
          terms: ['integrations', 'salesforce', 'slack', 'api', 'connectors', 'integrate', 'apps'],
        },
        {
          id: 'M3',
          kind: 'must_have',
          text: 'Enterprise security: SSO, SOC 2 and admin controls',
          owner: 'security_legal',
          terms: ['sso', 'saml', 'soc 2', 'security', 'enterprise', 'admin', 'permissions', 'audit log', 'compliance', 'hipaa'],
        },
        {
          id: 'D1',
          kind: 'deal_breaker',
          text: 'Per-seat pricing that jumps sharply as more teams join',
          owner: 'procurement',
          terms: ['pricing', 'seat', 'seats', 'per user', 'per seat', 'minimum', 'billed annually', 'enterprise', 'plan'],
        },
      ],
    },
    vendors: [
      { name: 'monday.com', urls: ['https://monday.com/work-management', 'https://monday.com/pricing'] },
      { name: 'Asana', urls: ['https://asana.com/product', 'https://asana.com/pricing'] },
      { name: 'ClickUp', urls: ['https://clickup.com/', 'https://clickup.com/pricing'] },
    ],
  },
  {
    key: 'analytics',
    label: 'PostHog vs Mixpanel vs Amplitude',
    blurb: 'The deal from the lab: a stored run plus the one-paragraph fix. Opens instantly, no model calls.',
    mode: 'replay',
    replayId: 'replay-analytics',
    brief: {
      id: 'product-analytics-eu-series-b',
      buyer: 'Series B B2B SaaS company, ~120 employees, HQ in Berlin, customers mostly in the EU',
      need: 'Product analytics so PMs can answer funnel and retention questions without filing data tickets',
      stack: ['React web app', 'Segment', 'Snowflake', 'dbt'],
      budget: 'Roughly $30k-$60k per year; finance wants predictable cost',
      statusQuo: 'Keep using SQL dashboards in the BI tool, maintained by one overloaded data analyst',
      requirements: [],
    },
    vendors: [
      { name: 'PostHog', urls: ['https://posthog.com/product-analytics', 'https://posthog.com/pricing'] },
      { name: 'Mixpanel', urls: ['https://mixpanel.com/', 'https://mixpanel.com/pricing/'] },
      { name: 'Amplitude', urls: ['https://amplitude.com/amplitude-analytics', 'https://amplitude.com/pricing'] },
    ],
  },
  {
    key: 'custom',
    label: 'Your own deal',
    blurb: 'Your product and up to three competitors. Use live URLs or paste an unpublished draft.',
    mode: 'live',
    brief: {
      id: 'custom',
      buyer: '',
      need: '',
      stack: [],
      budget: '',
      statusQuo: '',
      requirements: [
        { id: 'M1', kind: 'must_have', text: '', owner: 'champion', terms: [] },
        { id: 'M2', kind: 'must_have', text: '', owner: 'technical_evaluator', terms: [] },
        { id: 'D1', kind: 'deal_breaker', text: '', owner: 'procurement', terms: [] },
      ],
    },
    vendors: [
      { name: '', urls: [''] },
      { name: '', urls: [''] },
    ],
  },
];
