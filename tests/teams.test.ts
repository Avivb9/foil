import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as freeze } from '../api/_routes/runs-freeze';
import { POST as invite } from '../api/_routes/runs-invite';
import { POST as run } from '../api/_routes/runs-run';
import { onTrial, runLimit } from '../api/_lib/plans';
import { teamFunctions, type Shelf } from '../scripts/local-teams';
import { canon, isInvite, mergeDraft, mergePanel, newComments, type SharedDraft, type TeamComment } from '../src/logic/team';

// The database is a stand-in that follows supabase/foil_teams.sql. The SQL itself needs a real Postgres.
const need = (id: string, text: string, owner = 'champion') => ({ id, text, owner, kind: 'must_have' as const });
const brief: SharedDraft = {
  name: 'Pricing page', buyer: 'A software company', need: 'See usage', budget: '$10k', statusQuo: 'Spreadsheets', createdAt: 1, updatedAt: 1,
  vendors: [{ name: 'Acme', url: 'https://acme.example/' }], requirements: [need('R1', 'EU hosting'), need('R2', 'A yearly price')],
};
const edit = (p: Partial<SharedDraft>): SharedDraft => ({ ...brief, ...p });

describe('two people change one test', () => {
  it('keeps both changes when they touch different things', () => {
    const { draft, clashes } = mergeDraft(brief, edit({ budget: '$20k' }), edit({ buyer: 'A bank', requirements: [need('R1', 'EU hosting'), need('R2', 'A yearly price'), need('R3', 'SSO')] }), 99);
    expect(draft).toMatchObject({ budget: '$20k', buyer: 'A bank', updatedAt: 99 });
    expect(draft.requirements.map((r) => r.text)).toEqual(['EU hosting', 'A yearly price', 'SSO']);
    expect(clashes).toEqual([]);
  });

  it('keeps mine on the same line, and hands me the other words', () => {
    const { draft, clashes } = mergeDraft(brief, edit({ budget: '$20k' }), edit({ budget: '$30k' }));
    expect(draft.budget).toBe('$20k');
    expect(clashes).toEqual([{ what: 'the budget', theirs: '$30k' }]);
  });

  it('gives two new needs with the same number their own numbers', () => {
    const { draft } = mergeDraft(brief, edit({ requirements: [...brief.requirements, need('R3', 'Mine')] }), edit({ requirements: [...brief.requirements, need('R3', 'Theirs')] }));
    expect(draft.requirements.map((r) => r.text)).toEqual(['EU hosting', 'A yearly price', 'Theirs', 'Mine']);
    expect(new Set(draft.requirements.map((r) => r.id)).size).toBe(4);
  });

  it('removes a need one person removed, unless the other one was changing it', () => {
    const without = edit({ requirements: [need('R1', 'EU hosting')] });
    expect(mergeDraft(brief, without, brief).draft.requirements).toHaveLength(1);
    expect(mergeDraft(brief, brief, without).draft.requirements).toHaveLength(1);
    expect(mergeDraft(brief, without, edit({ requirements: [need('R1', 'EU hosting'), need('R2', 'A monthly price')] })).draft.requirements.map((r) => r.text)).toEqual(['EU hosting', 'A monthly price']);
  });

  it('does not make old results look old when nothing in the brief changed', () => {
    const { draft } = mergeDraft(brief, edit({ last: { owner: null, k: 0, n: 3 } }), brief, 99);
    expect(draft).toMatchObject({ updatedAt: 1, last: { n: 3 } });
  });

  it('sends nothing back when a teammate checked the draft and this person changed nothing', () => {
    const draft = edit({ drafted: true });
    for (const drafted of [false, undefined]) {
      const theirs = edit({ drafted, budget: '$20k' });
      expect(canon(mergeDraft(draft, draft, theirs).draft)).toBe(canon(theirs));
      expect(mergeDraft(draft, theirs, draft).draft.drafted).toBeFalsy();
    }
  });
  it('puts two buyers changed by two people together, and picks one version of the same buyer', () => {
    const b = (who: string, v = 1) => ({ who, cares: '', no: '', always: [], v });
    const both = mergePanel({}, { champion: b('Mine') } as any, { procurement: b('Theirs') } as any);
    expect([both.panel.champion?.who, both.panel.procurement?.who, both.clashes.length]).toEqual(['Mine', 'Theirs', 0]);
    const same = mergePanel({}, { champion: b('Mine') } as any, { champion: b('Theirs', 4) } as any);
    expect(same.panel.champion).toMatchObject({ who: 'Mine', v: 5 });
    expect(same.clashes).toHaveLength(1);
  });
});

describe('small rules', () => {
  const c = (id: number, author: string) => ({ id, author }) as TeamComment;
  it('tells people only about new comments by others, and nothing on the first look', () => {
    expect(newComments([c(1, 'a'), c(2, 'b')], 'a', undefined)).toEqual({ fresh: [], seen: 2 });
    expect(newComments([c(1, 'a'), c(2, 'b'), c(3, 'a')], 'a', 1)).toEqual({ fresh: [c(2, 'b')], seen: 3 });
  });
  it('accepts only real invite codes', () => {
    expect(isInvite('a'.repeat(64))).toBe(true);
    expect(isInvite('../../settings')).toBe(false);
    expect(isInvite(undefined)).toBe(false);
  });
  it('gives a free trial the smaller allowance, whatever the plan', () => {
    const a = (effective: string, status: string, currentPeriodEnd: string | null = null) => ({ effective, status, currentPeriodEnd });
    expect([a('team', 'trialing'), a('pmm', 'trialing'), a('team', 'active', 'x'), a('team', 'trialing', 'x'), a('free', 'free')].map(runLimit)).toEqual([200, 200, 1000, 1000, 0]);
    expect(runLimit(null)).toBe(0);
    expect(onTrial(a('team', 'trialing', 'x'))).toBe(false);
  });
});

// ── The server and two browsers, on one stand-in database ──
const ANA = '11111111-1111-4111-8111-111111111111';
const BEN = '22222222-2222-4222-8222-222222222222';
const EVE = '33333333-3333-4333-8333-333333333333';
let db: Shelf;
let fn: ReturnType<typeof teamFunctions>;
let mails: { to: string; subject: string; text: string }[];
let asked: string[];
const page = '<html><body><main><h1>Acme</h1><p>We host all customer data in Frankfurt and never move it out of the EU. Plans start at $49 a month.</p><p>Install with one line of code, or send events from your own servers. Every plan includes single sign-on, roles and an export of everything you collect.</p></main></body></html>';
const memo = { vendors: [{ vendor: 'Acme', fitScore: 7, requirements: [{ id: 'R1', status: 'met', quote: 'We host all customer data in Frankfurt', url: 'https://acme.example/' }] }], preferred: 'Acme' };
const mail = (id: string) => [...db.users.values()].find((u) => u.id === id)!.email;

beforeEach(() => {
  mails = [];
  asked = [];
  db = { users: new Map(), accounts: new Map(), used: new Map(), copies: [], runs: [] };
  for (const [id, name, plan] of [[ANA, 'Ana', 'team'], [BEN, 'Ben', 'free'], [EVE, 'Eve', 'pmm']]) {
    db.users.set(`${name.toLowerCase()}@acme.com`, { id, email: `${name.toLowerCase()}@acme.com` });
    db.accounts.set(id, { name, effective: plan, status: plan === 'free' ? 'free' : 'active' });
  }
  fn = teamFunctions(db);
  Object.assign(fn, {
    saas_server_account: (a: any) => db.accounts.get(a.p_user) ?? null,
    saas_server_use: (a: any) => {
      const n = (db.used.get(a.p_user) ?? 0) + a.p_units;
      if (n > a.p_limit) return -1;
      db.used.set(a.p_user, n);
      return n;
    },
    saas_foil_server_snapshot: (a: any) => db.copies.find((c) => c.id === a.p_id && c.user === a.p_user)?.payload ?? null,
    saas_foil_server_save: (a: any) => {
      const at = new Date(1e12 + db.copies.length + db.runs.length).toISOString();
      if (a.p_kind === 'snapshot') return db.copies.push({ id: a.p.id, user: a.p_user, deal: a.p.dealId, createdAt: at, payload: a.p.payload }), { id: a.p.id };
      return db.runs.push({ id: db.runs.length + 1, user: a.p_user, deal: a.p.dealId, snapshotId: a.p.snapshotId, variant: a.p.variant, createdAt: at, payload: a.p.payload }), { id: db.runs.length };
    },
  });
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
  vi.stubEnv('FOIL_TEAMS', 'on');
  vi.stubEnv('VITE_TEAMS', 'on');
  vi.stubEnv('RESEND_API_KEY', 'test');
  vi.stubEnv('MAIL_FROM', 'Foil <x@example.com>');
  vi.stubEnv('PUBLIC_URL', 'https://foil.test');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const u = String(input);
    const who = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '') ?? '';
    if (u.includes('/auth/v1/user')) return Response.json({ id: who, email: mail(who) });
    if (u.includes('generativelanguage')) return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(memo) }] } }] });
    if (u.includes('api.resend.com')) return mails.push(JSON.parse(String(init?.body))), Response.json({});
    if (u.startsWith('https://acme.example')) return new Response(page, { headers: { 'content-type': 'text/html' } });
    const name = /\/rpc\/(\w+)/.exec(u)![1];
    asked.push(name);
    try {
      return Response.json(fn[name](JSON.parse(String(init?.body)), who) ?? null);
    } catch (e) {
      return Response.json({ code: 'P0001', message: (e as Error).message }, { status: 400 });
    }
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.doUnmock('../src/lib/cloud');
  vi.resetModules();
});
vi.mock('node:dns/promises', () => ({ default: { lookup: async () => [{ address: '93.184.216.34', family: 4 }] }, lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));

const call = async (route: (r: Request) => Promise<Response>, who: string, body: unknown) => {
  const res = await route(new Request('https://foil.test/api/runs/x', { method: 'POST', headers: { authorization: `Bearer ${who}` }, body: JSON.stringify(body) }));
  return { http: res.status, ...(await res.json()) };
};
/** Ana's team, with Ben in it. */
async function together() {
  fn.saas_foil_team_create({ p_name: 'Acme marketing', p_panel: {} }, ANA);
  const r = await call(invite, ANA, { email: 'Ben@acme.com' });
  fn.saas_foil_team_join({ p_token: r.link.split('/join/')[1] }, BEN);
}

describe('invites', () => {
  it('sends a link that works once, and only for the invited address', async () => {
    fn.saas_foil_team_create({ p_name: 'Acme marketing', p_panel: {} }, ANA);
    const r = await call(invite, ANA, { email: 'ben@acme.com' });
    expect(r).toMatchObject({ http: 200, email: 'ben@acme.com', sent: true });
    expect(mails[0]).toMatchObject({ to: 'ben@acme.com', subject: 'Ana invited you to Acme marketing on Foil' });
    expect(mails[0].text).toContain(r.link);
    const p_token = r.link.split('/join/')[1];
    expect(isInvite(p_token)).toBe(true);
    expect(fn.saas_foil_team_invite_look({ p_token }, null)).toMatchObject({ team: 'Acme marketing', by: 'Ana', email: 'b…@acme.com', open: true, mine: false });
    expect(() => fn.saas_foil_team_join({ p_token }, EVE)).toThrow('another email address');
    fn.saas_foil_team_join({ p_token }, BEN);
    expect(() => fn.saas_foil_team_join({ p_token }, BEN)).toThrow('no longer works');
  });
  it('passes the reason on when the team cannot invite, and never sends an email then', async () => {
    await together();
    mails = [];
    expect(await call(invite, ANA, { email: 'ben@acme.com' })).toEqual({ http: 400, error: 'That person is already in your team.' });
    expect(await call(invite, BEN, { email: 'eve@acme.com' })).toEqual({ http: 400, error: 'Only the team owner can invite people.' });
    expect(await call(invite, EVE, { email: 'ben@acme.com' })).toMatchObject({ http: 400, error: 'You are not in a team.' });
    expect(mails).toEqual([]);
  });
  it('keeps line breaks in a name out of the email', async () => {
    db.accounts.get(ANA)!.name = 'Ana\r\nBcc: x@evil.com';
    fn.saas_foil_team_create({ p_name: 'Acme\nmarketing', p_panel: {} }, ANA);
    await call(invite, ANA, { email: 'ben@acme.com' });
    expect(mails[0].subject).not.toMatch(/[\r\n]/);
  });
  it('still gives the link when email is not set up', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    fn.saas_foil_team_create({ p_name: 'Acme marketing', p_panel: {} }, ANA);
    expect(await call(invite, ANA, { email: 'ben@acme.com' })).toMatchObject({ http: 200, sent: false });
  });
});

describe('who pays for a run', () => {
  const vendors = [{ name: 'Acme', url: 'https://acme.example/' }];
  const share = (by: string, p_deal = 'd-1') => fn.saas_foil_team_put({ p_deal, p_draft: brief, p_rev: 0 }, by);
  it('charges the owner for a shared test, and keeps the copy with them', async () => {
    await together();
    share(BEN);
    const f = await call(freeze, BEN, { dealId: 'd-1', vendors });
    expect(f.snapshotId.startsWith(`${ANA.slice(0, 8)}:d-1@`)).toBe(true);
    const r = await call(run, BEN, { dealId: 'd-1', snapshotId: f.snapshotId, brief: { requirements: [need('R1', 'EU hosting')] } });
    expect(r).toMatchObject({ http: 200, limit: 1000 });
    expect([db.used.get(ANA), db.used.get(BEN)]).toEqual([1, undefined]);
    expect((fn.saas_foil_team_runs({ p_deal: 'd-1' }, ANA) as any).runs).toHaveLength(1);
  });
  it('pauses runs when the owner’s plan ends, and says who can fix it', async () => {
    await together();
    share(ANA);
    db.accounts.get(ANA)!.effective = 'free';
    const r = await call(freeze, BEN, { dealId: 'd-1', vendors });
    expect(r.http).toBe(402);
    expect(r.error).toContain('The team owner can renew it');
  });
  it('refuses someone outside the team, and someone who left', async () => {
    await together();
    share(ANA);
    const f = await call(freeze, ANA, { dealId: 'd-1', vendors });
    const body = { dealId: 'd-1', snapshotId: f.snapshotId, brief: {} };
    expect((await call(run, EVE, body)).http).toBe(404);
    fn.saas_foil_team_remove({ p_user: BEN }, BEN);
    expect((await call(run, BEN, body)).http).toBe(402);
    expect(() => fn.saas_foil_team_runs({ p_deal: 'd-1' }, BEN)).toThrow('not in a team');
  });
  it('does not let a teammate open the owner’s private test by its id', async () => {
    await together();
    await call(freeze, ANA, { dealId: 'd-secret', vendors });
    expect(() => share(BEN, 'd-secret')).toThrow('Only the team owner can share this test.');
  });
  it('asks nothing about teams while they are switched off', async () => {
    vi.stubEnv('FOIL_TEAMS', '');
    expect((await call(freeze, EVE, { dealId: 'd-1', vendors })).snapshotId.startsWith(EVE.slice(0, 8))).toBe(true);
    expect((await call(invite, ANA, { email: 'ben@acme.com' })).http).toBe(501);
    expect(asked.some((a) => a.includes('_team'))).toBe(false);
  });
});

/** One person's browser: its own stores, its own copy of the sync code. */
async function browser(me: string) {
  vi.resetModules();
  const saved = new Map<string, string>();
  const localStorage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('document', { hidden: false, addEventListener: () => undefined });
  // The page's own timers stay off, so each step below happens when the test says so.
  vi.stubGlobal('window', { localStorage, location: { pathname: '/deals' }, setTimeout: () => 0, clearTimeout: () => undefined });
  const rpc = async (name: string, args: Record<string, unknown>) => {
    try {
      return { data: structuredClone(await fn[name](structuredClone(args), me)) ?? null, error: null };
    } catch (e) {
      return { data: null, error: { code: 'P0001', message: (e as Error).message } };
    }
  };
  const state = { ready: true, session: {}, account: db.accounts.get(me) };
  vi.doMock('../src/lib/cloud', () => ({ supabase: { rpc }, api: (_: string, body: unknown) => call(invite, me, body), useCloud: Object.assign(() => state, { getState: () => state, subscribe: () => undefined }) }));
  const team = await import('../src/lib/team');
  const { useDeals } = await import('../src/store/deals');
  const { useApp } = await import('../src/store/app');
  const { firstStop } = await import('../src/logic/firstPage');
  useApp.setState({ notifications: [] });
  team.startTeam();
  await team.syncTeam();
  return { ...team, useDeals, useApp, firstStop, saved, tests: () => useDeals.getState().drafts, notes: () => useApp.getState().notifications.map((n) => n.title) };
}

// Each one loads the app twice, which a busy computer needs a moment for.
describe('two browsers', { timeout: 30_000 }, () => {
  const draft = { name: 'Pricing page', buyer: 'A software company', need: 'See usage', budget: '$10k', statusQuo: 'Spreadsheets', vendors: brief.vendors, requirements: brief.requirements };

  it('work on the same test, from the invite to a comment', async () => {
    const ana = await browser(ANA);
    await ana.createTeam('Acme marketing');
    const mineOnly = ana.useDeals.getState().saveDraft({ ...draft, name: 'Private page' });
    const d = ana.useDeals.getState().saveDraft(draft);
    await ana.shareTest(d);
    const { link } = await ana.invite('ben@acme.com');

    const ben = await browser(BEN);
    expect(ben.tests()).toEqual([]);
    await ben.joinTeam(link.split('/join/')[1]);
    expect(ben.tests().map((t) => t.name)).toEqual(['Pricing page']);
    expect(ben.notes()).toEqual([]);

    // Both change it before either has seen the other's change.
    ana.useDeals.getState().updateDraft(d.id, { ...ana.tests().find((t) => t.id === d.id)!, budget: '$20k' });
    ben.useDeals.getState().updateDraft(d.id, { ...ben.tests()[0], buyer: 'A bank' });
    await ben.syncTeam();
    await ana.syncTeam();
    await ben.syncTeam();
    for (const who of [ana, ben]) expect(who.tests().find((t) => t.id === d.id)).toMatchObject({ budget: '$20k', buyer: 'A bank' });

    // The same line: the last one to save keeps theirs, and gets the other words under the bell.
    ana.useDeals.getState().updateDraft(d.id, { ...ana.tests().find((t) => t.id === d.id)!, need: 'From Ana' });
    ben.useDeals.getState().updateDraft(d.id, { ...ben.tests()[0], need: 'From Ben' });
    await ana.syncTeam();
    await ben.syncTeam();
    await ana.syncTeam();
    expect([ana.tests().find((t) => t.id === d.id)!.need, ben.tests()[0].need]).toEqual(['From Ben', 'From Ben']);
    expect(ben.notes()).toEqual(['You and Ana both changed what they want to do']);
    expect(ben.useApp.getState().notifications[0].body).toContain('From Ana');

    await ben.addComment(d.id, 'Legal will ask about this.', { buyer: 'security_legal', need: 'R1', text: 'EU hosting', k: 2, n: 3 });
    await ana.syncTeam();
    expect(ana.notes()[0]).toBe('Ben commented on “Pricing page”');
    await ana.syncTeam();
    expect(ana.notes().filter((n) => n.includes('commented'))).toHaveLength(1);
    expect(ben.tests().some((t) => t.id === mineOnly.id)).toBe(false);
  });

  it('give each other nothing back when someone leaves: the team keeps its tests, and they keep their own', async () => {
    const ana = await browser(ANA);
    await ana.createTeam('Acme marketing');
    ana.useApp.setState({ panel: { champion: { who: 'Team buyer', cares: '', no: '', always: [], v: 1 } } as any });
    await ana.syncTeam();
    await ana.shareTest(ana.useDeals.getState().saveDraft({ ...draft, name: 'By Ana' }));
    const { link } = await ana.invite('ben@acme.com');

    const ben = await browser(BEN);
    ben.useApp.setState({ panel: { champion: { who: 'Ben’s buyer', cares: '', no: '', always: [], v: 1 } } as any });
    await ben.joinTeam(link.split('/join/')[1]);
    expect(ben.useApp.getState().panel.champion?.who).toBe('Team buyer');
    await ben.shareTest(ben.useDeals.getState().saveDraft({ ...draft, name: 'By Ben' }));
    await ana.syncTeam();
    expect(ana.tests().map((t) => t.name).sort()).toEqual(['By Ana', 'By Ben']);

    await ben.removePerson(BEN);
    expect(ben.tests().map((t) => [t.name, t.team])).toEqual([['By Ben', undefined]]);
    expect(ben.useApp.getState().panel.champion?.who).toBe('Ben’s buyer');
    await ana.syncTeam();
    expect(ana.tests()).toHaveLength(2);

    await ana.closeTeam();
    expect(ana.tests().map((t) => t.team)).toEqual([undefined, undefined]);
    expect(ana.useApp.getState().panel.champion?.who).toBe('Team buyer');
  });

  it('keep a change made while the team could not be reached', async () => {
    const ana = await browser(ANA);
    await ana.createTeam('Acme marketing');
    const d = ana.useDeals.getState().saveDraft(draft);
    await ana.shareTest(d);
    const real = fn.saas_foil_team;
    fn.saas_foil_team = () => { throw new Error('down'); };
    ana.useDeals.getState().updateDraft(d.id, { ...ana.tests()[0], budget: '$99k' });
    await ana.syncTeam();
    expect(ana.useTeam.getState().offline).toBe(true);
    fn.saas_foil_team = real;
    await ana.syncTeam();
    expect((fn.saas_foil_team({}, ANA) as any).tests[0].draft.budget).toBe('$99k');
  });

  it('open the invite first after signing up', async () => {
    const ben = await browser(BEN);
    expect(ben.firstStop()).toBe('/deals');
    ben.saved.set('foil-invite', 'a'.repeat(64));
    expect(ben.firstStop()).toBe(`/join/${'a'.repeat(64)}`);
  });
});
