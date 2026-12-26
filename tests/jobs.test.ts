import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as start } from '../api/_routes/runs-start';
import { POST as step } from '../api/_routes/runs-step';

// A stand-in for the database that follows supabase/foil_jobs.sql. The SQL itself needs a real Postgres.
const ID = '11111111-1111-4111-8111-111111111111';
const TOKEN = '22222222-2222-4222-8222-222222222222';
const page = 'We host all data in Frankfurt and never move it out of the EU.';
const memo = { vendors: [{ vendor: 'Acme', fitScore: 7, requirements: [{ id: 'R1', status: 'met', quote: page, url: 'https://acme.com/' }] }], preferred: 'Acme' };
const q = (n: number) => Array<string>(n).fill('user-123:d-1@2026-a');

let installed: boolean;
let job: any;
let plan: string;
let model: () => Response;
let mails: any[];
let runs: number;
let units: number;

const view = () => ({ id: ID, dealId: 'd-1', status: job.status, done: job.done, total: job.queue.length, error: job.error, by: job.payload.by });
const db: Record<string, (a: any) => unknown> = {
  saas_server_account: () => ({ effective: plan, email: 'owner@example.com' }),
  saas_server_use: (a) => (units += a.p_units),
  saas_foil_server_snapshot: () => ({ vendors: [{ name: 'Acme', pages: [{ url: 'https://acme.com/', text: page }] }] }),
  saas_foil_server_save: () => ({ id: ++runs }),
  saas_foil_job_start: (a) => {
    if (job?.status !== 'running') job = { status: 'running', done: 0, misses: 0, error: null, queue: a.p_queue, payload: a.p_payload, origin: a.p_origin, until: 0 };
    return view();
  },
  saas_foil_job_claim: (a) => {
    if (job.status !== 'running' || job.until > Date.now() || (a.p_user !== 'user-1234567' && a.p_token !== TOKEN)) return null;
    job.until = Date.now() + 130_000;
    job.lease = 'lease';
    return { ...view(), userId: 'user-1234567', lease: 'lease', misses: job.misses, origin: job.origin, queue: job.queue, payload: job.payload };
  },
  saas_foil_job_report: (a) => {
    const ok = a.p_error === null;
    const last = ok && job.done + 1 >= job.queue.length;
    if (job.status === 'running') job.status = last ? 'done' : !ok && (a.p_final || job.misses >= 1) ? 'failed' : 'running';
    if (ok) job.done++;
    job.misses = ok ? 0 : job.misses + 1;
    job.error = a.p_error;
    job.until = ok ? 0 : Date.now() + 20_000;
    return view();
  },
};

beforeEach(() => {
  installed = true;
  job = null;
  plan = 'pmm';
  mails = [];
  runs = 0;
  units = 0;
  model = () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(memo) }] } }] });
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const u = String(input);
    if (u.includes('/auth/v1/user')) return Response.json({ id: 'user-1234567', email: null });
    if (u.includes('generativelanguage')) return model();
    if (u.includes('api.resend.com')) return mails.push(JSON.parse(String(init?.body))), Response.json({});
    const fn = /\/rpc\/(\w+)/.exec(u)![1];
    if (!installed && fn.includes('_job_')) return Response.json({ code: 'PGRST202' }, { status: 404 });
    return Response.json(db[fn](JSON.parse(String(init?.body))) ?? null);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const call = async (route: (r: Request) => Promise<Response>, body: unknown, signedIn = true) => {
  const p = route(new Request('https://foil.test/api/runs/x', { method: 'POST', headers: signedIn ? { authorization: 'Bearer t' } : {}, body: JSON.stringify(body) }));
  await vi.runAllTimersAsync();
  const res = await p;
  return { http: res.status, ...(await res.json()) };
};
const begin = (n: number) => call(start, { dealId: 'd-1', name: 'Pricing', brief: { requirements: [{ id: 'R1', text: 'EU hosting', owner: 'security_legal' }] }, queue: q(n) });

describe('a test that carries on without the page', () => {
  it('says so when the database part is missing, so the page can run the test itself', async () => {
    installed = false;
    expect((await begin(3)).http).toBe(501);
  });
  it('does one run for each call from the open page', async () => {
    expect(await begin(2)).toMatchObject({ http: 200, status: 'running', done: 0, total: 2, email: false });
    expect(await call(step, { jobId: ID })).toMatchObject({ status: 'running', done: 1, used: 1 });
    expect(await call(step, { jobId: ID })).toMatchObject({ status: 'done', done: 2, used: 2 });
    expect(await call(step, { jobId: ID })).toMatchObject({ status: 'waiting' });
    expect([runs, units]).toEqual([2, 2]);
  });
  it('finishes with nobody signed in, using only the job’s own token, and sends one email', async () => {
    vi.stubEnv('RESEND_API_KEY', 'k');
    vi.stubEnv('MAIL_FROM', 'Foil <foil@example.com>');
    expect(await begin(3)).toMatchObject({ email: true });
    for (let i = 0; i < 3 && job.status === 'running'; i++) await call(step, { jobId: ID, token: TOKEN }, false);
    expect([job.status, runs, units]).toEqual(['done', 3, 3]);
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'owner@example.com', subject: 'Your page test is done: Pricing' });
    expect(mails[0].text).toContain('https://foil.test/deals/d-1');
  });
  it('joins a test a teammate already started, says whose it is, and does not promise an email', async () => {
    vi.stubEnv('RESEND_API_KEY', 'k');
    vi.stubEnv('MAIL_FROM', 'Foil <foil@example.com>');
    await begin(2);
    job.payload.by = 'teammate';
    expect(await begin(20)).toMatchObject({ total: 2, by: 'teammate', email: false });
  });
  it('does nothing for a wrong token or a stranger', async () => {
    await begin(2);
    expect(await call(step, { jobId: ID, token: ID }, false)).toMatchObject({ status: 'waiting' });
    expect((await call(step, { jobId: ID, token: 'x' }, false)).http).toBe(404);
    expect((await call(step, { jobId: ID }, false)).http).toBe(401);
    expect(runs).toBe(0);
  });
  it('never lets two callers do the same run', async () => {
    await begin(1);
    const both = await Promise.all([call(step, { jobId: ID }), call(step, { jobId: ID, token: TOKEN }, false)]);
    expect(both.map((r) => r.status).sort()).toEqual(['done', 'waiting']);
    expect(runs).toBe(1);
  });
  it('gives a busy model one more try, then ends, and counts neither', async () => {
    model = () => new Response('', { status: 429 });
    await begin(2);
    expect(await call(step, { jobId: ID })).toMatchObject({ status: 'running', error: expect.stringMatching(/busy/) });
    vi.setSystemTime(Date.now() + 21_000);
    expect(await call(step, { jobId: ID })).toMatchObject({ status: 'failed' });
    expect([runs, units]).toEqual([0, 0]);
  });
  it('ends at once when the plan has run out', async () => {
    await begin(2);
    plan = 'free';
    expect(await call(step, { jobId: ID, token: TOKEN }, false)).toMatchObject({ status: 'failed', error: expect.stringMatching(/plan has ended/) });
  });
  it('refuses copies that belong to someone else, and very long lists', async () => {
    expect((await call(start, { dealId: 'd-1', brief: {}, queue: ['other:d-1@x'] })).http).toBe(404);
    expect((await call(start, { dealId: 'd-1', brief: {}, queue: q(41) })).http).toBe(400);
  });
  it('asks the database for functions the migrations really make, with arguments they take', () => {
    const sql = readFileSync('supabase/foil_jobs.sql', 'utf8') + readFileSync('supabase/foil_teams.sql', 'utf8');
    const code = ['api', 'src'].flatMap((d) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(`${d}/${f}`, 'utf8'))).join('\n');
    const made = new Map([...sql.matchAll(/create function public\.(\w+)\(([^)]*)\)/g)].map((m) => [m[1], m[2].split(',').map((p) => ({ name: p.trim().split(' ')[0], needed: !p.includes(' default ') }))]));
    const used = new Set([...code.matchAll(/'(saas_foil_(?:job|team)\w*)'/g)].map((m) => m[1]));
    expect([...used].filter((n) => !made.has(n))).toEqual([]);
    // useRuns picks the pair of names for a private or a shared test, and adds _stop to them.
    expect([...made.keys()].filter((n) => !used.has(n) && !/_job_stop$/.test(n))).toEqual([]);
    for (const [, name, args] of code.matchAll(/'(saas_foil_(?:job|team)\w*)', \{([^}]*)/g)) {
      const sent = [...args.matchAll(/(p_\w+):/g)].map((m) => m[1]);
      const takes = made.get(name)!;
      expect(sent.filter((a) => !takes.some((p) => p.name === a)), name).toEqual([]);
      expect(takes.filter((p) => p.needed && !sent.includes(p.name)), name).toEqual([]);
    }
  });
  it('really sends every database call the app makes', () => {
    // supabase-js sends a call only once its answer is read. Stop once looked fine and did nothing.
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    const calls = files.flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/(.{0,30})\bsupabase\s*\.(?:rpc|from)\((?:[^()]|\([^()]*\))*\)(\s*\.\w+)?/g)].map((m) => ({ f, read: /(await|return|=>)\s*$/.test(m[1]) || /\.then$/.test(m[2] ?? ''), text: m[0] })));
    // Nothing slips past the pattern above.
    expect(calls.length).toBe(files.flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/\bsupabase\s*\.(?:rpc|from)\(/g)]).length);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((c) => !c.read)).toEqual([]);
  });
});
