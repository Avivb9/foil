export type ComponentKey = 'alternatives' | 'unique' | 'value' | 'target' | 'category';

export type Fields = Record<ComponentKey, string>;

export type PressureMode = 'friendly' | 'tough' | 'brutal';

export type Weights = Record<ComponentKey, number>;

export type Lens =
  | 'budget'
  | 'differentiation'
  | 'technical'
  | 'clarity'
  | 'category'
  | 'procurement'
  | 'legal';

export type Severity = 'minor' | 'serious' | 'dealbreaker';

export interface Persona {
  id: string;
  name: string;
  role: string;
  lens: Lens;
  bio: string;
  color: string; // tailwind-friendly hex
  enabled: boolean;
  custom?: boolean;
}

export interface Objection {
  personaId: string;
  component: ComponentKey | 'statement';
  gut: string;
  objection: string;
  quote: string;
  severity: Severity;
  fix: string;
  extra?: { label: string; text: string };
}

export interface ComponentScore {
  score: number;
  explanation: string;
  findings: string[];
}

export interface ScoreResult {
  overall: number;
  weighted: number;
  readability: { adjustment: number; wordsPerSentence: number; note: string };
  components: Record<ComponentKey, ComponentScore>;
  buzzwords: string[];
  placeholders: number;
}

export interface RunSnapshot {
  id: string;
  at: string; // ISO
  fields: Fields;
  company: string;
  mode: PressureMode;
  personaIds: string[];
  label?: string;
}

export type SparStatus = 'Draft' | 'Needs work' | 'In review' | 'Launch-ready';

/** The five AI buyers reading one wording of the statement, once. */
export interface StatementRead {
  at: string;
  statement: string;
  /** The buyers as they were, from panelKey. */
  buyers: string;
  model: string;
  answers: { role: string; buyer: number; stops: boolean; quote: string | null; says: string; fix: string }[];
}

export interface Spar {
  id: string;
  company: string;
  product: string;
  segment: string; // short descriptor for the list, e.g. "Security operations"
  owner: string;
  status: SparStatus;
  mode: PressureMode;
  draft: Fields;
  lastRun: RunSnapshot | null;
  versions: RunSnapshot[];
  /** What the AI buyers said about the statement, oldest first. */
  reads?: StatementRead[];
  createdAt: string;
  updatedAt: string;
}

export interface Report {
  id: string;
  sparId: string;
  title: string;
  createdAt: string;
  createdBy: string;
  slug: string;
  snapshot: RunSnapshot;
  /** What the AI buyers said about these exact words, if they were asked. */
  reads?: StatementRead[];
}
