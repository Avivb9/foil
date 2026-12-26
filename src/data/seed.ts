import type { Fields, PressureMode, Report, RunSnapshot, Spar, SparStatus } from '../logic/types';
import { EXAMPLES } from './examples';

/** Shown as the owner of every built-in example, so it never reads as a real person's work. */
export const EXAMPLE_OWNER = 'Example';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  href: string;
  kind: 'score' | 'objection' | 'comment' | 'team';
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const ALL_PERSONAS = ['dana', 'marcus', 'priya', 'tyler', 'helen'];

function snap(id: string, company: string, fields: Fields, at: string, mode: PressureMode, label: string): RunSnapshot {
  return { id, at, fields, company, mode, personaIds: ALL_PERSONAS, label };
}

interface SeedSpar {
  id: string;
  company: string;
  product: string;
  segment: string;
  status: SparStatus;
  mode: PressureMode;
  createdDaysAgo: number;
  versions: { label: string; daysAgo: number; fields: Fields }[];
}

const weak = EXAMPLES.find((e) => e.id === 'weak')!.fields;

const SEED_SPARS: SeedSpar[] = [
  {
    id: 'kestrel',
    company: 'Kestrel',
    product: 'Kestrel Triage',
    segment: 'Security operations',
    status: 'Needs work',
    mode: 'tough',
    createdDaysAgo: 9,
    versions: [
      {
        label: 'Launch brief draft',
        daysAgo: 9,
        fields: {
          alternatives: '',
          unique: 'empowers organizations to seamlessly transform their SOC with cutting-edge automation',
          value: '',
          target: 'organizations of all sizes',
          category: 'leading AI-powered, end-to-end security platform',
        },
      },
      { label: 'Website v1', daysAgo: 2, fields: weak },
    ],
  },
  {
    id: 'ledgerline',
    company: 'Ledgerline',
    product: 'Ledgerline AP',
    segment: 'Finance operations',
    status: 'Launch-ready',
    mode: 'brutal',
    createdDaysAgo: 41,
    versions: [
      {
        label: 'First draft',
        daysAgo: 41,
        fields: {
          alternatives: 'manual processes',
          unique: 'AI-powered invoice processing that streamlines accounts payable',
          value: 'save time at month-end',
          target: 'finance teams',
          category: 'finance automation platform',
        },
      },
      {
        label: 'After CFO interviews',
        daysAgo: 30,
        fields: {
          alternatives: 'NetSuite’s native AP module and spreadsheets',
          unique: 'matches invoices to purchase orders automatically',
          value: 'closes the books faster',
          target: 'Controllers at multi-entity companies',
          category: 'AP automation software',
        },
      },
      {
        label: 'Sales feedback round',
        daysAgo: 16,
        fields: {
          alternatives: 'NetSuite’s native AP module, Bill.com, and a shared inbox plus spreadsheets',
          unique: 'reconciles invoices across NetSuite subsidiaries by matching each one to the PO and receipt',
          value: 'cuts month-end close by 4.5 days for multi-entity teams',
          target: 'Controllers at multi-entity SaaS companies (500–5,000 employees) running NetSuite',
          category: 'AP automation software',
        },
      },
      {
        label: 'Launch final',
        daysAgo: 3,
        fields: {
          alternatives: 'NetSuite’s native AP module, Bill.com, and a shared inbox plus spreadsheets',
          unique:
            'reconciles invoices across up to 40 NetSuite subsidiaries by matching each one to the PO, receipt and intercompany entry in a single pass',
          value: 'cuts month-end close by 4.5 days (median across 63 finance teams), with payback in under 3 months',
          target: 'Controllers at multi-entity SaaS and healthcare companies (500–5,000 employees) running NetSuite',
          category: 'AP automation software',
        },
      },
    ],
  },
  {
    id: 'tessera',
    company: 'Tessera',
    product: 'Tessera Lineage',
    segment: 'Data infrastructure',
    status: 'In review',
    mode: 'tough',
    createdDaysAgo: 22,
    versions: [
      {
        label: 'First pass',
        daysAgo: 22,
        fields: {
          alternatives: 'legacy data quality tools',
          unique: 'end-to-end visibility into your data stack',
          value: 'trustworthy data and better decisions',
          target: 'data-driven companies',
          category: 'data trust platform',
        },
      },
      {
        label: 'Post win/loss review',
        daysAgo: 11,
        fields: {
          alternatives: 'Monte Carlo and dbt tests written by hand',
          unique: 'shows which dashboards break when a dbt model changes',
          value: 'fewer broken dashboards',
          target: 'Analytics engineering teams on dbt',
          category: 'data observability tool',
        },
      },
      {
        label: 'Rewrite with Foil',
        daysAgo: 1,
        fields: {
          alternatives: 'Monte Carlo and dbt tests written by hand',
          unique: 'traces every broken dashboard back to the exact dbt model and commit that caused it, using your own git history',
          value: 'helps data teams find root causes faster',
          target: 'Analytics engineering leads at Series B–D startups on Snowflake and dbt',
          category: 'data observability tool',
        },
      },
    ],
  },
  {
    id: 'quillmate',
    company: 'Quillmate',
    product: 'Quillmate Assist',
    segment: 'Revenue enablement',
    status: 'Needs work',
    mode: 'tough',
    createdDaysAgo: 14,
    versions: [
      {
        label: 'Board deck language',
        daysAgo: 14,
        fields: {
          alternatives: 'traditional sales training',
          unique: 'next-gen AI-powered coaching platform for revenue teams',
          value: 'drives growth',
          target: 'revenue teams',
          category: 'revenue platform',
        },
      },
      {
        label: 'Enablement draft',
        daysAgo: 4,
        fields: {
          alternatives: 'Gong and manager ride-alongs',
          unique: 'AI-powered coaching that gives reps real-time feedback',
          value: 'improves win rates and ramps reps faster',
          target: 'Sales teams',
          category: 'revenue intelligence platform',
        },
      },
    ],
  },
  {
    id: 'harborline',
    company: 'Harborline',
    product: 'Harborline Fleet',
    segment: 'Logistics',
    status: 'Draft',
    mode: 'friendly',
    createdDaysAgo: 6,
    versions: [
      {
        label: 'Discovery notes',
        daysAgo: 6,
        fields: {
          alternatives: 'Fleetio, paper inspection sheets, and the shop manager’s whiteboard',
          unique: 'predicts which trucks will fail inspection next week using the fault codes they already send to Samsara',
          value: 'reduces roadside breakdowns',
          target: 'Maintenance directors at regional trucking fleets with 50–500 trucks',
          category: 'fleet maintenance software',
        },
      },
    ],
  },
];

export function buildSpars(): Spar[] {
  return SEED_SPARS.map((s) => {
    const versions = s.versions.map((v, i) =>
      snap(`${s.id}-v${i + 1}`, s.company, v.fields, ago(v.daysAgo * DAY + (i + 2) * HOUR), s.mode, v.label),
    );
    const last = versions[versions.length - 1];
    return {
      id: s.id,
      company: s.company,
      product: s.product,
      segment: s.segment,
      owner: EXAMPLE_OWNER,
      status: s.status,
      mode: s.mode,
      draft: { ...last.fields },
      lastRun: { ...last },
      versions,
      createdAt: ago(s.createdDaysAgo * DAY),
      updatedAt: last.at,
    };
  });
}

export function buildReports(spars: Spar[]): Report[] {
  const find = (id: string) => spars.find((s) => s.id === id)!;
  const mk = (id: string, sparId: string, title: string, versionIdx: number, daysAgo: number, slug: string): Report => {
    const sp = find(sparId);
    const v = sp.versions[Math.min(versionIdx, sp.versions.length - 1)];
    return { id, sparId, title, createdAt: ago(daysAgo * DAY), createdBy: EXAMPLE_OWNER, slug, snapshot: { ...v } };
  };
  return [
    mk('r-ledgerline-launch', 'ledgerline', 'Ledgerline launch readiness review', 3, 0.1, 'ldg-7f3k2q'),
    mk('r-tessera-sko', 'tessera', 'Tessera SKO messaging check', 2, 1, 'tsr-9a1m4x'),
    mk('r-quillmate', 'quillmate', 'Quillmate enablement draft teardown', 1, 4, 'qml-2c8v6p'),
    mk('r-kestrel-baseline', 'kestrel', 'Kestrel baseline before repositioning', 1, 2, 'kst-5h7d1w'),
    mk('r-ledgerline-v1', 'ledgerline', 'Ledgerline first baseline', 0, 40, 'ldg-1b4n8r'),
  ];
}

const SPAR_IDS = new Map(SEED_SPARS.map((s) => [s.id, s.versions.length]));
const REPORT_TITLES = new Map(buildReports(buildSpars()).map((r) => [r.id, r.title]));

/** True for a built-in example nobody has edited, run again or saved a version of. */
export function isUntouchedSpar(s: Spar): boolean {
  const last = s.versions[s.versions.length - 1];
  return SPAR_IDS.get(s.id) === s.versions.length && !!last && s.updatedAt === last.at && s.lastRun?.id === last.id;
}

/** True for a built-in example report that still has its original title. */
export const isUntouchedReport = (r: Report): boolean => REPORT_TITLES.get(r.id) === r.title;
