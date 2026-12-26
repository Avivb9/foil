// Keeps this browser and the team in step. Changes go out a second after you make them, and
// everyone else's come in every few seconds while the page is on screen.
// Nothing here runs while TEAMS is off.
import { create } from 'zustand';
import type { Panel } from '../../api/_lib/buyers';
import { runLimit } from '../../api/_lib/plans';
import { TEAMS } from '../logic/flags';
import { canon, clearInvite, isDirty, mergeDraft, mergePanel, newComments, sharedPart, type Clash, type CommentAbout, type SharedDraft, type TeamComment } from '../logic/team';
import { useApp } from '../store/app';
import { useDeals, type DraftDeal } from '../store/deals';
import { toast } from '../store/ui';
import { api, supabase, useCloud } from './cloud';

export interface Member { id: string; name: string; email: string; joinedAt: string }
export interface Invite { id: string; email: string; expiresAt: string }
interface ServerTest { id: string; draft: SharedDraft; rev: number; sharedBy: string | null; by: string | null; byName: string; at: string }
export interface Team {
  mark: string;
  id: string;
  name: string;
  me: string;
  owner: string;
  /** What the owner's plan is worth now. Shared tests run on "team". */
  plan: string;
  /** The owner is on a free trial, which includes fewer runs. */
  trial: boolean;
  /** Runs the owner's plan used this month, and how many it includes. */
  used: number;
  limit: number;
  /** Per shared test, how many copies and runs there are. */
  work: Record<string, number>;
  panel: Panel;
  panelRev: number;
  members: Member[];
  invites: Invite[];
  tests: ServerTest[];
  comments: TeamComment[];
}

interface TeamState {
  /** The first answer has arrived, or teams are off. */
  ready: boolean;
  team: Team | null;
  /** The last try failed. Changes wait here and go out later. */
  offline: boolean;
}
export const useTeam = create<TeamState>(() => ({ ready: !TEAMS, team: null, offline: false }));
/** True once it is known whether there is a team. Without an account there is none. */
export const useTeamReady = () => {
  const ready = useTeam((s) => s.ready);
  const visitor = useCloud((s) => s.ready && !s.account);
  return ready || visitor;
};
/** The account's saved work did not load, so the team is not asked for either. Nothing waits for it. */
export const teamUnreachable = () => {
  if (TEAMS) useTeam.setState({ ready: true, offline: true });
};

const LOST = 'Foil could not reach your team. Try again in a minute.';
/** Calls one team function. Refusals from the database are written for people; anything else is not. */
async function call<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.code === 'P0001' ? error.message : LOST);
  return data as T;
}

// One thing at a time, so an answer is never applied on top of a newer one.
let chain: Promise<unknown> = Promise.resolve();
const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
  const p = chain.then(fn);
  chain = p.catch(() => undefined);
  return p;
};

const setDraft = (id: string, fn: (d: DraftDeal) => DraftDeal) => useDeals.setState((s) => ({ drafts: s.drafts.map((d) => (d.id === id ? fn(d) : d)) }));
const unmark = ({ team: _t, ...d }: DraftDeal): DraftDeal => d;

function tell(clashes: Clash[], who: string, where: string, href: string) {
  for (const c of clashes) {
    useApp.getState().pushNotification({ kind: 'team', title: `You and ${who} both changed ${c.what}`, body: `On ${where}. Yours is saved. Theirs was: “${c.theirs || 'nothing'}”`, href });
    toast({ tone: 'info', title: `You and ${who} both changed ${c.what}`, body: 'Yours is saved. Theirs is under the bell.' });
  }
}

/** Saves a form that was open for a while. What a teammate changed in the meantime stays, unless the same line was changed here too. */
export function saveOver(id: string, opened: SharedDraft, form: Partial<SharedDraft>) {
  const d = useDeals.getState().drafts.find((x) => x.id === id);
  if (!d) return;
  if (!d.team) return useDeals.getState().updateDraft(id, { ...d, ...form });
  const { draft, clashes } = mergeDraft(opened, { ...opened, ...form }, sharedPart(d));
  tell(clashes, d.team.byName, `“${draft.name}”`, `/deals/${id}/edit`);
  useDeals.getState().updateDraft(id, draft);
}

/** Someone else's version of a test, put together with what this browser changed. */
function take(d: DraftDeal, x: ServerTest): DraftDeal {
  const mark = { rev: x.rev, by: x.by, byName: x.byName, at: x.at, sharedBy: x.sharedBy, base: x.draft, own: d.team?.own ?? (d.team ? undefined : true) };
  if (!d.team || !isDirty(d)) return { ...x.draft, id: d.id, edit: d.edit, team: mark };
  const { draft, clashes } = mergeDraft(d.team.base, sharedPart(d), x.draft);
  tell(clashes, x.byName, `“${draft.name}”`, `/deals/${d.id}/edit`);
  return { ...draft, id: d.id, edit: d.edit, team: mark };
}

function applyPanel(panel: Panel, rev: number, owner = false) {
  const s = useApp.getState();
  if (!s.shared) return useApp.setState({ panel, shared: { rev, base: panel, own: s.panel, owner } });
  if (rev <= s.shared.rev) return;
  const { panel: next, clashes } = mergePanel(s.shared.base, s.panel, panel);
  useApp.setState({ panel: next, shared: { ...s.shared, rev, base: panel } });
  tell(clashes, 'a teammate', 'your buyers', '/buyers');
}

function apply(t: Team) {
  const known = useApp.getState().shared;
  applyPanel(t.panel, t.panelRev, t.owner === t.me);

  const left = new Map(t.tests.map((x) => [x.id, x]));
  const gone: DraftDeal[] = [];
  const drafts = useDeals.getState().drafts.flatMap((d) => {
    const x = left.get(d.id);
    left.delete(d.id);
    if (x) return [!d.team || x.rev > d.team.rev ? take(d, x) : d];
    if (!d.team || d.team.pending) return [d];
    gone.push(d);
    return d.team.own ? [unmark(d)] : [];
  });
  const added = [...left.values()].map((x) => take({ ...x.draft, id: x.id, team: { ...x, base: x.draft } }, x));
  useDeals.setState({ drafts: [...added, ...drafts] });
  useTeam.setState({ team: t, ready: true, offline: false });

  const { fresh, seen } = newComments(t.comments, t.me, known?.seen);
  const s = useApp.getState();
  if (s.shared && s.shared.seen !== seen) useApp.setState({ shared: { ...s.shared, seen } });
  // Someone who just joined sees everything as new, and needs no list of it.
  if (known?.seen === undefined) return;
  for (const x of left.values()) if (x.sharedBy !== t.me) s.pushNotification({ id: `test-${x.id}`, kind: 'team', title: `${x.byName} shared a page test`, body: `“${x.draft.name}” is now in your list.`, href: `/deals/${x.id}` });
  for (const d of gone) s.pushNotification({ kind: 'team', title: `“${d.name}” is no longer shared`, body: d.team?.own ? 'A teammate took it out of the team. You shared it, so you keep it as your own test.' : 'A teammate took it out of the team.', href: d.team?.own ? `/deals/${d.id}` : '/deals' });
  for (const c of fresh) {
    const name = t.tests.find((x) => x.id === c.dealId)?.draft.name;
    s.pushNotification({ id: `comment-${c.id}`, kind: 'comment', title: `${c.name} commented on “${name}”`, body: c.body.length > 140 ? `${c.body.slice(0, 137)}…` : c.body, href: `/deals/${c.dealId}?comment=${c.id}` });
  }
}

/** No team any more, or never one. Tests of the person who paid for them stay; the others were the team's. */
function leftTeam() {
  const was = useTeam.getState().team;
  const s = useApp.getState();
  if (!s.shared && useDeals.getState().drafts.some((d) => d.team)) useDeals.setState((x) => ({ drafts: x.drafts.map(unmark) }));
  if (s.shared) {
    const owner = s.shared.owner;
    useDeals.setState((x) => ({ drafts: x.drafts.flatMap((d) => (!d.team ? [d] : owner || d.team.own ? [unmark(d)] : [])) }));
    useApp.setState({ panel: owner ? s.panel : s.shared.own, shared: null });
    if (!owner) s.pushNotification({ kind: 'team', title: `You are no longer in ${was?.name ?? 'the team'}`, body: 'Tests shared with the team are not in your list any more. Your own tests and buyers are back as they were.', href: '/deals' });
  }
  useTeam.setState({ team: null, ready: true, offline: false });
}

async function pull() {
  const t = await call<(Omit<Team, 'limit'> & { same?: boolean }) | null>('saas_foil_team', { p_mark: useTeam.getState().team?.mark ?? null });
  // Signed out while this was on its way: the browser no longer holds this person's work.
  if (!useCloud.getState().session) return;
  if (!t) return leftTeam();
  if (t.same) return useTeam.setState({ ready: true, offline: false });
  apply({ ...t, limit: runLimit({ effective: t.plan, status: t.trial ? 'trialing' : 'active', currentPeriodEnd: null }) });
}

type Saved = { ok: true; rev: number; by: string; byName: string; at: string };
type Put = Saved | ({ ok: false; gone?: boolean } & ServerTest);
async function put(id: string): Promise<void> {
  // A teammate may save in the same moment. Then their change comes back, is put together with this one, and goes out again.
  for (let i = 0; i < 4; i++) {
    const d = useDeals.getState().drafts.find((x) => x.id === id);
    const t = useTeam.getState().team;
    if (!d?.team || !t || !isDirty(d)) return;
    const sent = sharedPart(d);
    const r = await call<Put>('saas_foil_team_put', { p_deal: id, p_draft: sent, p_rev: d.team.rev });
    if (r.ok) {
      return setDraft(id, (x) => (x.team ? { ...x, team: { ...x.team, rev: r.rev, at: r.at, by: r.by, byName: r.byName, base: sent, pending: undefined } } : x));
    }
    if (r.gone) return setDraft(id, (x) => (x.team ? { ...x, team: { ...x.team, pending: undefined } } : x));
    setDraft(id, (x) => take(x, { ...r, id }));
  }
}

async function putPanel() {
  for (let i = 0; i < 4; i++) {
    const { panel, shared } = useApp.getState();
    if (!shared || canon(panel) === canon(shared.base)) return;
    const r = await call<{ ok: boolean; rev: number; panel?: Panel }>('saas_foil_team_panel', { p_panel: panel, p_rev: shared.rev });
    if (r.ok) return useApp.setState((s) => (s.shared ? { shared: { ...s.shared, rev: r.rev, base: panel } } : s));
    applyPanel(r.panel ?? {}, r.rev);
  }
}

/** Brings in the team's changes, then sends this browser's. */
export const syncTeam = () =>
  inTurn(async () => {
    if (!on) return;
    try {
      await pull();
      if (!useTeam.getState().team) return;
      for (const d of useDeals.getState().drafts) if (isDirty(d)) await put(d.id);
      await putPanel();
    } catch {
      useTeam.setState({ ready: true, offline: true });
    }
  });

let on = false;
let timer = 0;
let soon = 0;
/** Quick while a shared test or the team is on screen, slower elsewhere. */
const wait = () => (/^\/(deals\/|buyers|settings\/team)/.test(window.location.pathname) ? 7_000 : 25_000);
const loop = () => {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    if (document.hidden) return loop();
    void syncTeam().then(loop);
  }, wait());
};

/** Starts after the account's own workspace has loaded. */
export function startTeam() {
  if (!TEAMS || on) return;
  on = true;
  const changed = () => {
    if (!useTeam.getState().team) return;
    const { panel, shared } = useApp.getState();
    if (!useDeals.getState().drafts.some(isDirty) && (!shared || canon(panel) === canon(shared.base))) return;
    window.clearTimeout(soon);
    soon = window.setTimeout(() => void syncTeam(), 1200);
  };
  useDeals.subscribe(changed);
  useApp.subscribe((s, before) => s.panel !== before.panel && changed());
  document.addEventListener('visibilitychange', () => !document.hidden && void syncTeam());
  void syncTeam().then(loop);
}

// ── What people do ──

/** Does one thing to the team, then shows the result. */
const act = (fn: string, args: Record<string, unknown> = {}) =>
  inTurn(async () => {
    await call(fn, args);
    await pull();
  });

export const createTeam = (name: string) => act('saas_foil_team_create', { p_name: name, p_panel: useApp.getState().panel });
export const renameTeam = (name: string) => act('saas_foil_team_rename', { p_name: name });
export const closeTeam = () => act('saas_foil_team_close');
export const removePerson = (id: string) => act('saas_foil_team_remove', { p_user: id });
export const cancelInvite = (id: string) => act('saas_foil_team_uninvite', { p_id: id });
export const invite = async (email: string) => {
  const r = await api<{ link: string; email: string; sent: boolean }>('/api/runs/invite', { email });
  void syncTeam();
  return r;
};

export interface InviteLook { team: string; by: string; open: boolean; email: string; mine: boolean; member: boolean }
export const lookAtInvite = (token: string) => call<InviteLook | null>('saas_foil_team_invite_look', { p_token: token });
export async function joinTeam(token: string) {
  await act('saas_foil_team_join', { p_token: token });
  clearInvite();
}

/** Shares a test this person already has. Its copies and runs come along. */
export const shareTest = (d: DraftDeal) =>
  inTurn(async () => {
    const t = useTeam.getState().team;
    if (!t) throw new Error(LOST);
    const base = sharedPart(d);
    const r = await call<Saved>('saas_foil_team_put', { p_deal: d.id, p_draft: base, p_rev: 0 });
    setDraft(d.id, (x) => ({ ...x, team: { rev: r.rev, at: r.at, by: r.by, byName: r.byName, sharedBy: t.me, base, own: true } }));
    await pull();
  });

/** Opens a shared test before its page is read, so that reading it uses the team's plan. Returns the version to save on. */
export const reserveTest = (id: string, draft: SharedDraft) => inTurn(() => call<{ rev: number }>('saas_foil_team_put', { p_deal: id, p_draft: draft, p_rev: 0, p_new: true }).then((r) => r.rev));
/** Adds a new shared test to the list. It goes out to the others right away. */
export async function addShared(d: DraftDeal, rev: number) {
  const t = useTeam.getState().team;
  await inTurn(async () => {
    useDeals.setState((s) => ({ drafts: [{ ...d, team: { rev, at: new Date().toISOString(), by: t?.me ?? null, byName: '', sharedBy: t?.me ?? null, base: sharedPart(d), pending: true } }, ...s.drafts] }));
  });
  void syncTeam();
}

/** Makes a shared test private again. Only the owner and the person who shared it can. */
export const unshareTest = (d: DraftDeal) =>
  inTurn(async () => {
    await call('saas_foil_team_drop', { p_deal: d.id, p_keep: true });
    setDraft(d.id, unmark);
    await pull();
  });
/** Removes a shared test for everyone. */
export const dropTest = (d: DraftDeal) =>
  inTurn(async () => {
    await call('saas_foil_team_drop', { p_deal: d.id, p_keep: false });
    useDeals.getState().deleteDraft(d.id);
    await pull();
  });

export const addComment = (dealId: string, body: string, about: CommentAbout | null) => act('saas_foil_team_comment', { p_deal: dealId, p_body: body, p_about: about });
export const resolveComment = (id: number, done: boolean) => act('saas_foil_team_comment_done', { p_id: id, p_done: done });
export const deleteComment = (id: number) => act('saas_foil_team_comment_delete', { p_id: id });
