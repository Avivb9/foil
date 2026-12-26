import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callModel } from '../api/_lib/providers';
import { stepJob } from '../api/_lib/jobs';
import { BudgetError, budget, cost } from '../api/_lib/spend';
import { POST } from '../api/runs/[action]';
import { chargeFunctions, newBooks, type Books } from '../scripts/local-charge';
import type { Shelf } from '../scripts/local-teams';

const ME = '11111111-aaaa-4bbb-8ccc-000000000001';
const text = 'We host all data in Frankfurt and never move it out of the EU.';
const vendors = [{ name: 'Acme', pages: [{ url: 'https://acme.com/', status: 200, fetchedAt: '', sha256: 'a', chars: text.length, text, truncated: false, fullChars: text.length }] }];
const memo = { vendors: [{ vendor: 'Acme', fitScore: 7, requirements: [{ id: 'R1', status: 'met', quote: text, url: 'https://acme.com/' }] }], preferred: 'Acme', reason: '', confidence: 1 };
const month = () => new Date().toISOString().slice(0, 7);

let db: Shelf;
let books: Books;
let fn: Record<string, (a: any, me: string | null) => any>;
let model: () => Response | Promise<Response>;
let calls: number;
let shared: string[];
let missing: string[];

const reply = (usage: object = { promptTokenCount: 1000, candidatesTokenCount: 400, thoughtsTokenCount: 100 }) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(memo) }] } }], usageMetadata: usage });
const post = async (action: string, body: object) => {
  const p = POST(new Request(`https://foil.test/api/runs/${action}`, { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }));
  await vi.runAllTimersAsync();
  const r = await p;
  return { status: r.status, ...((await r.json()) as any) };
};
const run = (deal: string) => post('run', { dealId: deal, snapshotId: `${ME.slice(0, 8)}:${deal}@s`, brief: { requirements: [{ id: 'R1', text: 'EU hosting', owner: 'security_legal', kind: 'deal_breaker' }] } });
const ask = async (c: object = {}, tries = 1) => {
  const p = callModel({ provider: 'gemini', system: 'a'.repeat(200), user: '', ...c } as any, tries).then((r) => r, (e) => e);
  await vi.runAllTimersAsync();
  return p;
};
const spent = () => books.spend.get(month())?.micros ?? 0;

beforeEach(() => {
  for (const [k, v] of Object.entries({ GEMINI_API_KEY: 'test', GROQ_API_KEY: '', SAAS_SERVER_SECRET: 'x'.repeat(40), VITE_CHARGE: 'on', FOIL_AI_BUDGET_USD: '', FOIL_TEAMS: '' })) vi.stubEnv(k, v);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  db = { users: new Map(), accounts: new Map([[ME, { plan: 'pmm', effective: 'pmm', status: 'active' }]]), used: new Map(), copies: [], runs: [], jobs: [] };
  books = newBooks();
  shared = [];
  missing = [];
  calls = 0;
  model = () => reply();
  fn = {
    ...chargeFunctions({ ...db, sharedWith: (_, d) => shared.includes(d) }, books),
    saas_server_account: (a) => ({ ...db.accounts.get(a.p_user), userId: a.p_user }),
    saas_server_use: (a) => {
      const n = (db.used.get(a.p_user) ?? 0) + a.p_units;
      if (a.p_units > 0 && n > a.p_limit) return -1;
      db.used.set(a.p_user, n);
      return n;
    },
    saas_foil_server_snapshot: () => ({ vendors }),
    saas_foil_server_save: (a) => {
      db.runs.push({ id: db.runs.length + 1, user: a.p_user, deal: a.p.dealId, snapshotId: a.p.snapshotId, variant: 'base', createdAt: '', payload: a.p.payload });
      return { id: db.runs.length };
    },
  };
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) return Response.json({ id: ME, email: null });
    if (url.includes('generativelanguage')) {
      calls++;
      return model();
    }
    const name = url.split('/').pop()!;
    if (missing.includes(name) || !fn[name]) return Response.json({ code: 'PGRST202', message: 'missing' }, { status: 404 });
    return Response.json(fn[name](JSON.parse(String(init?.body)), ME) ?? null);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('page tests per plan', () => {
  it('lets Solo run three tests, and refuses the fourth before anything is spent', async () => {
    for (const d of ['d-1', 'd-2', 'd-3']) expect((await run(d)).status).toBe(200);
    calls = 0;
    const r = await run('d-4');
    expect(r).toMatchObject({ status: 402, error: 'Your plan holds 3 page tests at a time, and you have 3. Delete one to make room.' });
    expect(calls).toBe(0);
    expect(db.used.get(ME)).toBe(3);
    // The ones already started always carry on.
    expect((await run('d-1')).status).toBe(200);
  });
  it('refuses at the other doors too', async () => {
    for (const d of ['d-1', 'd-2', 'd-3']) await run(d);
    expect((await post('draft', { dealId: 'd-4', url: 'https://acme.com' })).status).toBe(402);
    expect((await post('freeze', { dealId: 'd-4', vendors: [{ name: 'A', url: 'https://acme.com' }] })).status).toBe(402);
    expect((await post('start', { dealId: 'd-4', queue: [`${ME.slice(0, 8)}:d-4@s`], brief: { requirements: [{ id: 'R1', text: 'EU hosting', owner: 'security_legal', kind: 'deal_breaker' }] } })).status).toBe(402);
  });
  it('makes room when a test is deleted', async () => {
    for (const d of ['d-1', 'd-2', 'd-3']) await run(d);
    fn.saas_foil_test_delete({ p_deal: 'd-2' }, ME);
    expect(db.runs.map((r) => r.deal)).toEqual(['d-1', 'd-3']);
    expect((await run('d-4')).status).toBe(200);
  });
  it('does not count tests that a team shares, and will not delete one from under the team', async () => {
    for (const d of ['d-1', 'd-2', 'd-3']) await run(d);
    shared = ['d-3'];
    expect(() => fn.saas_foil_test_delete({ p_deal: 'd-3' }, ME)).toThrow('shared with your team');
    expect((await run('d-4')).status).toBe(200);
  });
  it('changes nothing until it is switched on, and never blocks work when it cannot check', async () => {
    for (const d of ['d-1', 'd-2', 'd-3']) await run(d);
    missing = ['saas_foil_server_tests'];
    expect((await run('d-4')).status).toBe(200);
    missing = [];
    vi.stubEnv('VITE_CHARGE', '');
    expect((await run('d-5')).status).toBe(200);
  });
});

describe('the monthly limit on AI spending', () => {
  it('knows what a call costs, thinking included', async () => {
    expect(cost('gemini-3.5-flash-lite', 1_000_000, 0)).toBe(300_000);
    expect(cost('gemini-3.5-flash-lite', 0, 1_000_000)).toBe(2_500_000);
    expect(cost('a-model-nobody-priced', 1000, 1000)).toBeGreaterThan(cost('gemini-3.5-flash-lite', 1000, 1000) * 10);
    const r = await ask();
    expect(r.outputTokens).toBe(500);
  });
  it('reads the limit, and stops everything when it is mistyped', () => {
    expect(budget()).toBeNull();
    for (const [set, micros] of [['25', 25_000_000], ['$1,000', 1_000_000_000], ['0', 0], ['twenty', 0], ['-5', 0]] as const) {
      vi.stubEnv('FOIL_AI_BUDGET_USD', set);
      expect(budget()).toBe(micros);
    }
  });
  it('asks the database nothing when there is no limit', async () => {
    missing = ['saas_foil_server_spend'];
    expect((await ask()).attempts).toBe(1);
  });
  it('counts the real cost of each call', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '1');
    await ask();
    expect(spent()).toBe(cost('gemini-3.5-flash-lite', 1000, 500));
    expect(books.spend.get(month())!.calls).toBe(1);
  });
  it('gives the money back when the provider refused, and keeps it when a call was cut off', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '1');
    model = () => new Response('', { status: 429 });
    await ask({}, 2);
    expect(spent()).toBe(0);
    model = () => {
      throw new DOMException('slow', 'TimeoutError');
    };
    await ask();
    expect(spent()).toBeGreaterThan(10_000);
  });
  it('never goes over, however many calls arrive at once', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '0.1');
    const all = await Promise.all(Array.from({ length: 60 }, () => ask()));
    expect(all.filter((r) => r instanceof BudgetError).length).toBeGreaterThan(0);
    expect(all.filter((r) => r.attempts).length).toBeGreaterThan(0);
    expect(spent()).toBeLessThanOrEqual(100_000);
  });
  it('makes no call when the limit cannot be checked', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '1');
    missing = ['saas_foil_server_spend'];
    expect(await ask()).toBeInstanceOf(Error);
    expect(calls).toBe(0);
  });
  it('leaves someone else’s key out of it', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '0');
    expect((await ask({ apiKey: 'their own' })).attempts).toBe(1);
  });
  it('tells the customer, counts nothing, and does not try again', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '0');
    const r = await run('d-1');
    // 429 is below 500, so the page stops instead of asking once more.
    expect(r.status).toBe(429);
    expect(r.error).toContain('monthly limit for AI');
    expect(db.used.get(ME)).toBe(0);
    expect(db.runs).toHaveLength(0);
    expect(calls).toBe(0);
    for (const [action, body] of [['statement', { company: 'Acme', statement: 'Acme helps teams see what people do in their product, without a data team.' }]] as const) expect(await post(action, body)).toMatchObject({ status: 429, error: expect.stringContaining('monthly limit for AI') });
    expect(db.used.get(ME)).toBe(0);
  });
  it('ends a background test with the reason', async () => {
    vi.stubEnv('FOIL_AI_BUDGET_USD', '0');
    const told: any[] = [];
    fn.saas_foil_job_claim = () => ({ id: 'j', dealId: 'd-1', status: 'running', done: 0, total: 1, userId: ME, lease: 'l', misses: 0, origin: 'https://foil.test', queue: [`${ME.slice(0, 8)}:d-1@s`], payload: { dealId: 'd-1', brief: { requirements: [{ id: 'R1', text: 'EU hosting', owner: 'security_legal', kind: 'deal_breaker' }] } } });
    fn.saas_foil_job_report = (a) => (told.push(a), { id: 'j', dealId: 'd-1', status: 'failed', done: 0, total: 1, error: a.p_error });
    const p = stepJob('j', { userId: ME } as any).catch((e) => e);
    await vi.runAllTimersAsync();
    await p;
    expect(told[0]).toMatchObject({ p_final: true, p_error: expect.stringContaining('monthly limit for AI') });
  });
});
