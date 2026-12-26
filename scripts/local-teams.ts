// The functions of supabase/foil_teams.sql, kept in memory, for `npm run local -- team` and the tests.
// A refusal is thrown, as the database does. Its words are what the customer reads, so keep both files the same.
import { createHash, randomUUID } from 'node:crypto';

type Any = Record<string, any>;
export type Fn = Record<string, (a: Any, me: string | null) => unknown>;
export interface Shelf {
  users: Map<string, { id: string; email: string }>;
  accounts: Map<string, Any>;
  used: Map<string, number>;
  copies: { id: string; user: string; deal: string; createdAt: string; payload: any }[];
  runs: { id: number; user: string; deal: string; snapshotId: string; variant: string; createdAt: string; payload: any }[];
  jobs?: Any[];
  seen?: (j: Any) => unknown;
}
interface TeamRow { id: string; owner: string; name: string; panel: unknown; panelRev: number; rev: number }
interface TestRow { team: string; id: string; state: 'new' | 'live' | 'gone'; draft: Any; rev: number; sharedBy: string; by: string; at: string }

const PEOPLE = 10;
const TESTS = 10;
const DAY = 86_400_000;
const iso = (t = Date.now()) => new Date(t).toISOString();
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
/** The same words whatever order the fields are in, as jsonb compares them. */
const canon = (v: unknown): string => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const sameEdit = (a: Any, b: Any) => canon({ ...a, last: undefined }) === canon({ ...b, last: undefined });
export class Refused extends Error {}
const refuse = (m: string): never => {
  throw new Refused(m);
};

export function teamFunctions({ users, accounts, used, copies, runs, jobs = [], seen = (j) => j }: Shelf): Fn {
  const teams: TeamRow[] = [];
  const members: { user: string; team: string; joinedAt: string }[] = [];
  const invites: { id: string; team: string; email: string; hash: string; at: number; ends: number; used: boolean }[] = [];
  let tests: TestRow[] = [];
  let comments: { id: number; team: string; deal: string; author: string; body: string; about: unknown; at: string; resolvedAt: string | null }[] = [];
  let lastComment = 0;

  const teamOf = (me: string | null) => teams.find((t) => t.id === members.find((m) => m.user === me)?.team) ?? null;
  const mine = (me: string | null) => teamOf(me) ?? refuse('You are not in a team.');
  const mailOf = (id: string | null) => [...users.values()].find((u) => u.id === id)?.email ?? '';
  const nameOf = (id: string | null) => (id && (accounts.get(id)?.name?.trim() || mailOf(id).split('@')[0])) || 'Someone who left';
  const plan = (id: string): string => accounts.get(id)?.effective ?? 'free';
  const listed = (t: TeamRow) => tests.filter((x) => x.team === t.id && x.state === 'live');
  const find = (t: TeamRow, deal: string) => tests.find((x) => x.team === t.id && x.id === deal);
  const shared = (t: TeamRow, deal: string) => tests.some((x) => x.team === t.id && x.id === deal && x.state !== 'gone');
  const copyTest = (from: string, to: string, deal: string) => {
    const [a, b] = [`${from.slice(0, 8)}:`, `${to.slice(0, 8)}:`];
    const moved = (id: string) => b + id.slice(9);
    for (const s of copies.filter((c) => c.user === from && c.deal === deal && c.id.startsWith(a)))
      if (!copies.some((c) => c.id === moved(s.id)))
        copies.push({ ...s, id: moved(s.id), user: to, payload: { ...s.payload, id: moved(s.id), ...(s.payload.parentId?.startsWith(a) ? { parentId: moved(s.payload.parentId) } : {}) } });
    for (const r of runs.filter((x) => x.user === from && x.deal === deal && x.snapshotId.startsWith(a)))
      if (!runs.some((x) => x.user === to && x.deal === deal && x.createdAt === r.createdAt))
        runs.push({ ...r, id: Math.max(0, ...runs.map((x) => x.id)) + 1, user: to, snapshotId: moved(r.snapshotId), payload: { ...r.payload, snapshotId: moved(r.snapshotId) } });
  };
  /** The copies of one person's test, and with them its runs. */
  const erase = (user: string, deal: string) => {
    for (const list of [copies, runs] as { user: string; deal: string }[][]) for (const c of list.filter((c) => c.user === user && c.deal === deal)) list.splice(list.indexOf(c), 1);
  };
  const goodName = (n: string) => (n.trim().length >= 2 && n.trim().length <= 60 ? n.trim() : refuse('Give your team a name of 2 to 60 characters.'));

  return {
    saas_foil_team: (a, me) => {
      const t = teamOf(me);
      if (!t) return null;
      const acc = accounts.get(t.owner);
      const work = Object.fromEntries(listed(t).map((x) => [x.id, [...copies, ...runs].filter((r) => r.user === t.owner && r.deal === x.id).length]));
      const now = { plan: plan(t.owner), trial: acc?.status === 'trialing' && !acc?.currentPeriodEnd, used: used.get(t.owner) ?? 0, work };
      const mark = hash(JSON.stringify([t.id, t.rev, now]));
      if (mark === a.p_mark) return { mark, same: true };
      return {
        mark, id: t.id, name: t.name, me, owner: t.owner, ...now, panel: t.panel, panelRev: t.panelRev,
        members: members.filter((m) => m.team === t.id).map((m) => ({ id: m.user, name: nameOf(m.user), email: mailOf(m.user), joinedAt: m.joinedAt })),
        invites: t.owner === me ? invites.filter((i) => i.team === t.id && !i.used).map((i) => ({ id: i.id, email: i.email, expiresAt: iso(i.ends) })) : [],
        tests: listed(t).sort((x, y) => (x.at < y.at ? 1 : -1)).map((x) => ({ id: x.id, draft: x.draft, rev: x.rev, sharedBy: x.sharedBy, by: x.by, byName: nameOf(x.by), at: x.at })),
        comments: comments.filter((c) => c.team === t.id && find(t, c.deal)?.state === 'live').map((c) => ({ id: c.id, dealId: c.deal, author: c.author, name: nameOf(c.author), body: c.body, about: c.about, at: c.at, resolvedAt: c.resolvedAt })),
      };
    },
    saas_foil_team_create: (a, me) => {
      if (!me) return refuse('Sign in first.');
      if (plan(me) !== 'team') refuse('A shared workspace needs the Team plan.');
      if (teamOf(me)) refuse('You are already in a team.');
      const t = { id: randomUUID(), owner: me, name: goodName(a.p_name), panel: a.p_panel, panelRev: 1, rev: 1 };
      teams.push(t);
      members.push({ user: me, team: t.id, joinedAt: iso() });
      return null;
    },
    saas_foil_team_rename: (a, me) => {
      const t = mine(me);
      if (t.owner !== me) refuse('Only the team owner can rename the team.');
      t.name = goodName(a.p_name);
      t.rev++;
      return null;
    },
    saas_foil_team_remove: (a, me) => {
      const t = mine(me);
      if (a.p_user === t.owner) refuse('The owner cannot leave. Close the team instead.');
      if (me !== t.owner && me !== a.p_user) refuse('Only the team owner can remove people.');
      const at = members.findIndex((m) => m.user === a.p_user && m.team === t.id);
      if (at >= 0) members.splice(at, 1);
      t.rev++;
      return null;
    },
    saas_foil_team_close: (_, me) => {
      const t = mine(me);
      if (t.owner !== me) refuse('Only the team owner can close the team.');
      teams.splice(teams.indexOf(t), 1);
      for (const m of members.filter((x) => x.team === t.id)) members.splice(members.indexOf(m), 1);
      for (const i of invites.filter((x) => x.team === t.id)) invites.splice(invites.indexOf(i), 1);
      tests = tests.filter((x) => x.team !== t.id);
      comments = comments.filter((c) => c.team !== t.id);
      return null;
    },
    saas_foil_team_invite: (a, me) => {
      const t = mine(me);
      const email = String(a.p_email).trim().toLowerCase();
      if (t.owner !== me) refuse('Only the team owner can invite people.');
      if (plan(t.owner) !== 'team') refuse('Inviting people needs the Team plan.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) refuse('Enter a full email address, such as dana@acme.com.');
      if (members.some((m) => m.team === t.id && mailOf(m.user).toLowerCase() === email)) refuse('That person is already in your team.');
      if (invites.filter((i) => i.team === t.id && i.at > Date.now() - DAY).length >= 30) refuse('That is a lot of invites for one day. Try again tomorrow.');
      const older = invites.filter((i) => i.team === t.id && i.email === email && !i.used);
      const open = invites.filter((i) => i.team === t.id && !i.used && i.ends > Date.now() && !older.includes(i));
      if (members.filter((m) => m.team === t.id).length + open.length >= PEOPLE) refuse('A team holds up to 10 people, open invites included.');
      older.forEach((i) => (i.used = true));
      const token = `${randomUUID()}${randomUUID()}`.replaceAll('-', '');
      invites.push({ id: randomUUID(), team: t.id, email, hash: hash(token), at: Date.now(), ends: Date.now() + 7 * DAY, used: false });
      t.rev++;
      return { token, email, team: t.name, by: nameOf(t.owner) };
    },
    saas_foil_team_uninvite: (a, me) => {
      const t = mine(me);
      if (t.owner !== me) refuse('Only the team owner can cancel an invite.');
      for (const i of invites) if (i.id === a.p_id && i.team === t.id) i.used = true;
      t.rev++;
      return null;
    },
    saas_foil_team_invite_look: (a, me) => {
      const i = invites.find((x) => x.hash === hash(String(a.p_token)));
      const t = teams.find((x) => x.id === i?.team);
      if (!i || !t) return null;
      return { team: t.name, by: nameOf(t.owner), open: !i.used && i.ends > Date.now(), email: `${i.email[0]}…@${i.email.split('@')[1]}`, mine: mailOf(me).toLowerCase() === i.email, member: teamOf(me)?.id === t.id };
    },
    saas_foil_team_join: (a, me) => {
      const mail = mailOf(me).toLowerCase();
      if (!me || !mail) return refuse('Sign in first.');
      const i = invites.find((x) => x.hash === hash(String(a.p_token)));
      if (!i || i.used || i.ends <= Date.now()) return refuse('This invite no longer works. Ask for a new one.');
      if (i.email !== mail) refuse('This invite is for another email address.');
      if (teamOf(me)) refuse('You are already in a team. Leave it first, then open this link again.');
      if (members.filter((m) => m.team === i.team).length >= PEOPLE) refuse('This team is full. It holds up to 10 people.');
      i.used = true;
      members.push({ user: me, team: i.team, joinedAt: iso() });
      teams.find((t) => t.id === i.team)!.rev++;
      return null;
    },
    saas_foil_team_put: (a, me) => {
      const t = mine(me);
      let x = find(t, a.p_deal);
      if (!/^[\w-]{2,80}$/.test(a.p_deal)) refuse('Foil could not save this test for your team.');
      if (!x || x.state === 'gone') {
        if (a.p_rev !== 0) return { ok: false, gone: true };
        if (listed(t).length >= TESTS) refuse('Your team holds 10 page tests. Remove one first.');
        if (me !== t.owner) {
          if (x?.sharedBy !== me && copies.some((c) => c.user === t.owner && c.deal === a.p_deal)) refuse('Only the team owner can share this test.');
          copyTest(me!, t.owner, a.p_deal);
        }
        if (!x) tests.push((x = { team: t.id, id: a.p_deal, state: 'live', draft: {}, rev: 0, sharedBy: me!, by: me!, at: iso() }));
        Object.assign(x, { state: a.p_new ? 'new' : 'live', draft: a.p_draft, rev: x.rev + 1, sharedBy: me, by: me, at: iso() });
      } else if (x.rev !== a.p_rev) return { ok: false, rev: x.rev, draft: x.draft, by: x.by, byName: nameOf(x.by), at: x.at, sharedBy: x.sharedBy };
      else Object.assign(x, { state: 'live', rev: x.rev + 1, draft: a.p_draft, ...(x.state === 'live' && sameEdit(x.draft, a.p_draft) ? {} : { by: me, at: iso() }) });
      t.rev++;
      return { ok: true, rev: x.rev, by: x.by, byName: nameOf(x.by), at: x.at };
    },
    saas_foil_team_drop: (a, me) => {
      const t = mine(me);
      const x = find(t, a.p_deal);
      if (!x || x.state === 'gone') return null;
      if (a.p_keep && me !== t.owner) {
        if (x.sharedBy !== me) refuse('Only the owner, or the person who shared this test, can make it private.');
        copyTest(t.owner, me!, x.id);
        erase(t.owner, x.id);
      } else if (!a.p_keep) {
        if (me === t.owner || x.sharedBy !== t.owner) erase(t.owner, x.id);
        if (me !== t.owner && x.sharedBy === me) erase(me!, x.id);
      }
      comments = comments.filter((c) => c.team !== t.id || c.deal !== x.id);
      Object.assign(x, { state: 'gone', by: me, at: iso() });
      t.rev++;
      return null;
    },
    saas_foil_team_panel: (a, me) => {
      const t = mine(me);
      if (t.panelRev !== a.p_rev) return { ok: false, rev: t.panelRev, panel: t.panel };
      Object.assign(t, { panel: a.p_panel, panelRev: t.panelRev + 1, rev: t.rev + 1 });
      return { ok: true, rev: t.panelRev };
    },
    saas_foil_team_runs: (a, me) => {
      const t = mine(me);
      if (!shared(t, a.p_deal)) refuse('This test is not shared with you.');
      return {
        snapshots: copies.filter((c) => c.user === t.owner && c.deal === a.p_deal).map((c) => ({ id: c.id, createdAt: c.createdAt, vendors: c.payload.vendors })),
        runs: runs.filter((r) => r.user === t.owner && r.deal === a.p_deal).map((r) => ({ ...r.payload, id: r.id, snapshotId: r.snapshotId, variant: r.variant, createdAt: r.createdAt })),
      };
    },
    saas_foil_team_job: (a, me) => {
      const t = mine(me);
      const j = shared(t, a.p_deal) && jobs.filter((x) => x.user === t.owner && x.deal === a.p_deal).at(-1);
      return j ? seen(j) : null;
    },
    saas_foil_team_job_stop: (a, me) => {
      const t = mine(me);
      const j = jobs.find((x) => x.id === a.p_id && x.user === t.owner && x.status === 'running' && shared(t, x.deal));
      if (j) j.status = 'stopped';
      return null;
    },
    saas_foil_team_comment: (a, me) => {
      const t = mine(me);
      const body = String(a.p_body).trim();
      if (find(t, a.p_deal)?.state !== 'live') refuse('This test is no longer shared.');
      if (!body || body.length > 2000) refuse('A comment holds up to 2,000 characters.');
      comments.push({ id: ++lastComment, team: t.id, deal: a.p_deal, author: me!, body, about: a.p_about ?? null, at: iso(), resolvedAt: null });
      t.rev++;
      return lastComment;
    },
    saas_foil_team_comment_done: (a, me) => {
      const t = mine(me);
      for (const c of comments) if (c.id === a.p_id && c.team === t.id) c.resolvedAt = a.p_done ? iso() : null;
      t.rev++;
      return null;
    },
    saas_foil_team_comment_delete: (a, me) => {
      const t = mine(me);
      comments = comments.filter((c) => !(c.id === a.p_id && c.team === t.id && (c.author === me || t.owner === me)));
      t.rev++;
      return null;
    },
    saas_foil_team_holder: (a) => {
      const t = teamOf(a.p_user);
      return t && shared(t, a.p_deal) ? t.owner : null;
    },
  };
}
