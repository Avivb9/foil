import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { RoleKey } from '../../api/_lib/agent';
import { STANDARD, cleanPanel, sameText, type Buyer, type BuyerText, type Panel } from '../../api/_lib/buyers';
import { composeStatement } from '../logic/compose';
import type { PageReport, PageResultCopy } from '../logic/pageReport';
import { MAX_READS, readsFor } from '../logic/statement';
import { DEFAULT_PERSONAS, LENSES, PERSONA_COLORS } from '../data/personas';
import {
  EXAMPLE_OWNER,
  buildReports,
  buildSpars,
  isUntouchedReport,
  isUntouchedSpar,
  type AppNotification,
} from '../data/seed';
import { EMPTY_FIELDS } from '../data/examples';
import { DEFAULT_WEIGHTS } from '../logic/scoring';
import type { Fields, Lens, Persona, PressureMode, Report, RunSnapshot, Spar, StatementRead, Weights } from '../logic/types';

/** localStorage wrapper that never throws (private windows, blocked storage, quota). */
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      /* storage unavailable: keep state in memory only */
    }
  },
  removeItem: (name) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

export const uid = (prefix = 'id') => `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;

/** While in a team, `panel` is the team's. This remembers what the team saved last, and the buyers this person had before. */
export interface SharedPanel {
  rev: number;
  base: Panel;
  own: Panel;
  owner: boolean;
  /** The newest comment this person was told about. */
  seen?: number;
}

export interface Profile {
  name: string;
  title: string;
  email: string;
  timezone: string;
}

interface AppState {
  spars: Spar[];
  /** The AI buyers this workspace changed. The same five read every page test and every statement. */
  panel: Panel;
  shared: SharedPanel | null;
  /** The rule-based readers of the quick check. */
  personas: Persona[];
  reports: Report[];
  /** Saved page test results. */
  pageReports: PageReport[];
  weights: Weights;
  defaultMode: PressureMode;
  profile: Profile;
  workspaceName: string;
  notifications: AppNotification[];
  /** Put an alert in the bell when a check finds a deal-breaker. */
  notifyDealbreakers: boolean;
  /** The examples were already taken out for this account. */
  adopted: boolean;

  createSpar: (input: { company: string; product?: string; segment?: string; fields?: Fields; mode?: PressureMode }) => string;
  updateSpar: (id: string, patch: Partial<Omit<Spar, 'id'>>) => void;
  updateDraft: (id: string, fields: Partial<Fields>) => void;
  duplicateSpar: (id: string) => string | null;
  deleteSpar: (id: string) => void;
  recordRun: (id: string, run: RunSnapshot) => void;
  addRead: (id: string, read: StatementRead) => void;
  saveVersion: (id: string, label: string, snapshot: Omit<RunSnapshot, 'id' | 'at' | 'label'>) => RunSnapshot | null;
  restoreVersion: (id: string, versionId: string) => void;

  /** Saves a buyer as a new version, if the words changed. */
  setBuyer: (role: RoleKey, text: BuyerText) => void;
  /** A need from a lost deal, asked in every page test from now on. Null when there is no room. */
  addStanding: (role: RoleKey, need: { text: string; said?: string }) => string | null;
  removeStanding: (role: RoleKey, id: string) => void;

  togglePersona: (id: string) => void;
  addPersona: (p: { name: string; role: string; lens: Lens; bio?: string }) => Persona;
  updatePersona: (id: string, patch: Partial<Persona>) => void;
  removePersona: (id: string) => void;
  resetPersonas: () => void;

  createReport: (sparId: string, snapshot: RunSnapshot, title?: string) => Report;
  /** Saves a page test result as it stands. The same result is only saved once. */
  createPageReport: (dealId: string, title: string, result: PageResultCopy) => PageReport;
  renameReport: (id: string, title: string) => void;
  deleteReport: (id: string) => void;

  setWeights: (w: Weights) => void;
  resetWeights: () => void;
  setDefaultMode: (m: PressureMode) => void;
  setProfile: (p: Profile) => void;
  setWorkspaceName: (name: string) => void;

  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  /** With an id, the same note is only shown once, also across devices. */
  pushNotification: (n: Omit<AppNotification, 'id' | 'at' | 'read'> & { id?: string }) => void;
  setNotifyDealbreakers: (on: boolean) => void;

  /** First load after sign-in: take out untouched examples and put the account's name on the rest. */
  adoptAccount: (a: { name: string; email: string }) => void;
  addExamples: () => void;
  /** Signed in: start empty again. Signed out: back to the examples. */
  resetAll: (signedIn: boolean) => void;
}

const examples = () => {
  const spars = buildSpars();
  return { spars, reports: buildReports(spars) };
};

/** Signed-out visitors start with the labelled examples. Accounts drop them in adoptAccount. */
function seedState() {
  return {
    ...examples(),
    pageReports: [] as PageReport[],
    panel: {} as Panel,
    shared: null as SharedPanel | null,
    personas: DEFAULT_PERSONAS.map((p) => ({ ...p })),
    weights: { ...DEFAULT_WEIGHTS },
    defaultMode: 'tough' as PressureMode,
    profile: { name: '', title: '', email: '', timezone: '' } as Profile,
    workspaceName: '',
    notifications: [] as AppNotification[],
    notifyDealbreakers: true,
    adopted: false,
  };
}

/** Saved state from version 1 held invented teammates, alerts and a made-up person as the user. */
function migrate(old: unknown, version: number) {
  const s = (old ?? {}) as Partial<AppState> & { members?: unknown; notificationPrefs?: { dealbreakers?: boolean } };
  if (version >= 2) return s;
  const { members: _members, notificationPrefs, ...rest } = s;
  const invented = rest.profile?.email === 'aviv@northbeam.io';
  return {
    ...rest,
    profile: invented ? { name: '', title: '', email: '', timezone: '' } : { ...(rest.profile as Profile), timezone: '' },
    workspaceName: rest.workspaceName === 'Northbeam' ? '' : rest.workspaceName ?? '',
    notifications: (rest.notifications ?? []).filter((n) => !/^n[1-5]$/.test(n.id)),
    notifyDealbreakers: notificationPrefs?.dealbreakers ?? true,
    spars: (rest.spars ?? []).map((x) => (isUntouchedSpar(x) ? { ...x, owner: EXAMPLE_OWNER } : x)),
    reports: (rest.reports ?? []).map((r) => (isUntouchedReport(r) ? { ...r, createdBy: EXAMPLE_OWNER } : r)),
    adopted: false,
  };
}

/** The next version of a buyer. */
const change = (panel: Panel, role: RoleKey, patch: Partial<Omit<Buyer, 'v'>>): Panel => {
  const b: Buyer = panel[role] ?? { ...STANDARD[role], v: 1, always: [] };
  return cleanPanel({ ...panel, [role]: { ...b, ...patch, v: b.v + 1 } }) ?? {};
};
const nextStanding = (panel: Panel) => `A${Math.max(0, ...Object.values(panel).flatMap((b) => b.always.map((n) => Number(n.id.slice(1))))) + 1}`;

const now = () => new Date().toISOString();
const VERSION = 2;

/** The account's saved workspace, plus checks, reports and buyers made signed out in this browser. Untouched examples stay out. */
export function mergeWorkspace(saved: string, local: string): string {
  try {
    const parse = (raw: string) => {
      const x = JSON.parse(raw) as { state: unknown; version?: number };
      return migrate(x.state, x.version ?? 0) as AppState;
    };
    const a = parse(saved);
    const b = parse(local);
    const fresh = <T extends { id: string }>(mine: T[] = [], theirs: T[] = []) => mine.filter((x) => !theirs.some((y) => y.id === x.id));
    const who = (owner: string) => (['', 'You', EXAMPLE_OWNER].includes(owner) ? a.profile?.name || 'You' : owner);
    const spars = fresh(b.spars, a.spars).filter((x) => !isUntouchedSpar(x)).map((x) => ({ ...x, owner: who(x.owner) }));
    const reports = fresh(b.reports, a.reports).filter((r) => !isUntouchedReport(r)).map((r) => ({ ...r, createdBy: who(r.createdBy) }));
    const pageReports = fresh(b.pageReports, a.pageReports);
    const personas = fresh(b.personas, a.personas).filter((p) => p.custom);
    // Buyers set up signed out move to the account, unless the account already has its own.
    const panel = Object.keys(a.panel ?? {}).length ? a.panel : (b.panel ?? {});
    if (!spars.length && !reports.length && !pageReports.length && !personas.length && panel === a.panel) return saved;
    return JSON.stringify({
      state: { ...a, spars: [...spars, ...(a.spars ?? [])], reports: [...reports, ...(a.reports ?? [])], pageReports: [...pageReports, ...(a.pageReports ?? [])], personas: [...(a.personas ?? []), ...personas], panel },
      version: VERSION,
    });
  } catch {
    return saved;
  }
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...seedState(),

      createSpar: ({ company, product, segment, fields, mode }) => {
        const id = `${company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'check'}-${Math.random().toString(36).slice(2, 6)}`;
        const spar: Spar = {
          id,
          company: company.trim(),
          product: product?.trim() || company.trim(),
          segment: segment?.trim() ?? '',
          owner: get().profile.name || 'You',
          status: 'Draft',
          mode: mode ?? get().defaultMode,
          draft: { ...(fields ?? EMPTY_FIELDS) },
          lastRun: null,
          versions: [],
          createdAt: now(),
          updatedAt: now(),
        };
        set((s) => ({ spars: [spar, ...s.spars] }));
        return id;
      },

      addRead: (id, read) => set((s) => ({ spars: s.spars.map((x) => (x.id === id ? { ...x, reads: [...(x.reads ?? []), read].slice(-MAX_READS) } : x)) })),
      updateSpar: (id, patch) =>
        set((s) => ({ spars: s.spars.map((sp) => (sp.id === id ? { ...sp, ...patch, updatedAt: now() } : sp)) })),

      updateDraft: (id, fields) =>
        set((s) => ({
          spars: s.spars.map((sp) => (sp.id === id ? { ...sp, draft: { ...sp.draft, ...fields }, updatedAt: now() } : sp)),
        })),

      duplicateSpar: (id) => {
        const src = get().spars.find((s) => s.id === id);
        if (!src) return null;
        const newId = `${src.id}-copy-${Math.random().toString(36).slice(2, 5)}`;
        const copy: Spar = {
          ...src,
          id: newId,
          company: `${src.company} (copy)`,
          owner: get().profile.name || 'You',
          status: 'Draft',
          versions: [],
          reads: undefined,
          lastRun: null,
          draft: { ...src.draft },
          createdAt: now(),
          updatedAt: now(),
        };
        set((s) => ({ spars: [copy, ...s.spars] }));
        return newId;
      },

      deleteSpar: (id) => set((s) => ({ spars: s.spars.filter((sp) => sp.id !== id), reports: s.reports.filter((r) => r.sparId !== id) })),

      recordRun: (id, run) =>
        set((s) => ({
          spars: s.spars.map((sp) => (sp.id === id ? { ...sp, lastRun: run, updatedAt: run.at } : sp)),
        })),

      saveVersion: (id, label, snapshot) => {
        const sp = get().spars.find((s) => s.id === id);
        if (!sp) return null;
        const v: RunSnapshot = { ...snapshot, id: uid('v'), at: now(), label, fields: { ...snapshot.fields } };
        set((s) => ({
          spars: s.spars.map((x) => (x.id === id ? { ...x, versions: [...x.versions, v], updatedAt: now() } : x)),
        }));
        return v;
      },

      restoreVersion: (id, versionId) =>
        set((s) => ({
          spars: s.spars.map((sp) => {
            if (sp.id !== id) return sp;
            const v = sp.versions.find((x) => x.id === versionId);
            return v ? { ...sp, draft: { ...v.fields }, mode: v.mode, updatedAt: now() } : sp;
          }),
        })),

      setBuyer: (role, text) =>
        set((s) => {
          const next = change(s.panel, role, text)[role];
          return next && sameText(next, s.panel[role] ?? STANDARD[role]) ? s : { panel: change(s.panel, role, text) };
        }),
      addStanding: (role, need) => {
        const id = nextStanding(get().panel);
        const panel = change(get().panel, role, { always: [...(get().panel[role]?.always ?? []), { id, ...need }] });
        if (!panel[role]?.always.some((n) => n.id === id)) return null;
        set({ panel });
        return id;
      },
      removeStanding: (role, id) => set((s) => ({ panel: change(s.panel, role, { always: (s.panel[role]?.always ?? []).filter((n) => n.id !== id) }) })),

      togglePersona: (id) => set((s) => ({ personas: s.personas.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)) })),

      addPersona: ({ name, role, lens, bio }) => {
        const used = get().personas.length;
        const p: Persona = {
          id: uid('p'),
          name: name.trim(),
          role: role.trim(),
          lens,
          bio: bio?.trim() || `Reads your statement for ${LENSES[lens].label.toLowerCase()}.`,
          color: PERSONA_COLORS[used % PERSONA_COLORS.length],
          enabled: true,
          custom: true,
        };
        set((s) => ({ personas: [...s.personas, p] }));
        return p;
      },

      updatePersona: (id, patch) => set((s) => ({ personas: s.personas.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),

      removePersona: (id) => set((s) => ({ personas: s.personas.filter((p) => p.id !== id) })),

      resetPersonas: () => set({ personas: DEFAULT_PERSONAS.map((p) => ({ ...p })) }),

      createReport: (sparId, snapshot, title) => {
        const sp = get().spars.find((s) => s.id === sparId);
        const r: Report = {
          id: uid('r'),
          sparId,
          title: title?.trim() || `${sp?.company ?? 'Untitled'} positioning report`,
          createdAt: now(),
          createdBy: get().profile.name || 'You',
          slug: `${(sp?.company ?? 'spr').slice(0, 3).toLowerCase()}-${Math.random().toString(36).slice(2, 8)}`,
          snapshot: { ...snapshot, fields: { ...snapshot.fields } },
          reads: readsFor(sp?.reads ?? [], composeStatement(snapshot.company, snapshot.fields)),
        };
        set((s) => ({ reports: [r, ...s.reports] }));
        return r;
      },

      createPageReport: (dealId, title, result) => {
        // Pressing Share twice on the same result opens the same report.
        const same = get().pageReports.find((r) => r.dealId === dealId && JSON.stringify(r.result) === JSON.stringify(result));
        if (same) return same;
        const r: PageReport = { id: uid('pr'), dealId, title, createdAt: now(), createdBy: get().profile.name || 'You', result };
        set((s) => ({ pageReports: [r, ...s.pageReports] }));
        return r;
      },
      renameReport: (id, title) => {
        const named = <T extends { id: string }>(list: T[]) => list.map((r) => (r.id === id ? { ...r, title } : r));
        set((s) => ({ reports: named(s.reports), pageReports: named(s.pageReports) }));
      },
      deleteReport: (id) => set((s) => ({ reports: s.reports.filter((r) => r.id !== id), pageReports: s.pageReports.filter((r) => r.id !== id) })),

      setWeights: (weights) => set({ weights }),
      resetWeights: () => set({ weights: { ...DEFAULT_WEIGHTS } }),
      setDefaultMode: (defaultMode) => set({ defaultMode }),
      setProfile: (profile) => set({ profile }),
      setWorkspaceName: (workspaceName) => set({ workspaceName }),

      markNotificationRead: (id) => set((s) => ({ notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
      markAllNotificationsRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
      pushNotification: (n) =>
        set((s) => (n.id && s.notifications.some((x) => x.id === n.id) ? s : { notifications: [{ ...n, id: n.id ?? uid('n'), at: now(), read: false }, ...s.notifications].slice(0, 20) })),
      setNotifyDealbreakers: (notifyDealbreakers) => set({ notifyDealbreakers }),

      adoptAccount: ({ name, email }) =>
        set((s) => {
          if (s.adopted) return s;
          const mine = (who: string) => (['', 'You', 'Aviv Braun', EXAMPLE_OWNER].includes(who) ? name : who);
          const spars = s.spars.filter((x) => !isUntouchedSpar(x)).map((x) => ({ ...x, owner: mine(x.owner) }));
          const reports = s.reports.filter((r) => !isUntouchedReport(r)).map((r) => ({ ...r, createdBy: mine(r.createdBy) }));
          return { adopted: true, spars, reports, profile: { ...s.profile, name: s.profile.name || name, email: s.profile.email || email } };
        }),
      addExamples: () =>
        set((s) => {
          const ex = examples();
          const have = new Set([...s.spars, ...s.reports].map((x) => x.id));
          return { spars: [...s.spars, ...ex.spars.filter((x) => !have.has(x.id))], reports: [...s.reports, ...ex.reports.filter((x) => !have.has(x.id))] };
        }),
      resetAll: (signedIn) =>
        set((s) => ({ ...seedState(), profile: s.profile, workspaceName: s.workspaceName, ...(s.shared ? { shared: s.shared, panel: s.panel } : {}), ...(signedIn ? { spars: [], reports: [], adopted: true } : {}) })),
    }),
    {
      name: 'foil-workspace-v1',
      version: VERSION,
      migrate: (old, version) => migrate(old, version) as AppState,
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);

export function personaById(personas: Persona[], id: string): Persona | undefined {
  return personas.find((p) => p.id === id);
}
