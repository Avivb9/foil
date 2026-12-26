import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callModel, ProviderError } from '../api/_lib/providers';
import { POST } from '../api/_routes/runs-run';

const text = 'We host all data in Frankfurt and never move it out of the EU.';
const vendor = (name: string) => ({ name, pages: [{ url: `https://${name.toLowerCase()}.com/`, status: 200, fetchedAt: '', sha256: name, chars: text.length, text, truncated: false, fullChars: text.length }] });
const verdict = (name: string) => ({ vendor: name, fitScore: 7, requirements: [{ id: 'R1', status: 'met', quote: text, url: `https://${name.toLowerCase()}.com/` }] });
const gemini = (memo: unknown) => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(memo) }] } }] });

beforeEach(() => {
  vi.stubEnv('GEMINI_API_KEY', 'test');
  vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('asking the model', () => {
  const call = (attempts: number, budget?: number) => {
    const p = callModel({ provider: 'gemini', system: '', user: '' }, attempts, budget).then((r) => r.attempts, (e: ProviderError) => e.status);
    return vi.runAllTimersAsync().then(() => p);
  };
  it('tries again when the model is busy', async () => {
    let n = 0;
    vi.stubGlobal('fetch', async () => (++n < 3 ? new Response('', { status: 429 }) : gemini({})));
    expect(await call(3)).toBe(3);
  });
  it('turns a dropped or slow connection into an error it can report', async () => {
    vi.stubGlobal('fetch', async () => { throw new TypeError('fetch failed'); });
    expect(await call(1)).toBe(503);
    vi.stubGlobal('fetch', async () => { throw new DOMException('slow', 'TimeoutError'); });
    expect(await call(1)).toBe(504);
  });
  it('stops while there is still time to answer the customer', async () => {
    const spy = vi.fn(async () => new Response('"retryDelay": "30s"', { status: 429 }));
    vi.stubGlobal('fetch', spy);
    const t0 = Date.now();
    expect(await call(6, 95_000)).toBe(429);
    expect(Date.now() - t0).toBeLessThan(95_000);
    expect(spy.mock.calls.length).toBeGreaterThan(1);
  });
});

describe('POST /api/runs/run', () => {
  let vendors: ReturnType<typeof vendor>[];
  let model: () => Response;
  let units: number[];
  let saved: any[];
  const post = async () => {
    const p = POST(new Request('https://foil.test/x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ dealId: 'd-1', snapshotId: 'user-123:d-1@s', brief: { requirements: [{ id: 'R1', text: 'EU hosting', owner: 'security_legal', kind: 'deal_breaker' }] } }) }));
    await vi.runAllTimersAsync();
    const res = await p;
    return { status: res.status, ...(await res.json()) };
  };
  beforeEach(() => {
    vendors = [vendor('Acme'), vendor('Bolt')];
    units = [];
    saved = [];
    model = () => gemini({ vendors: [verdict('Acme'), verdict('Bolt')], preferred: 'Acme', reason: '', confidence: 1 });
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const u = String(input);
      if (u.includes('/auth/v1/user')) return Response.json({ id: 'user-1234567', email: null });
      if (u.includes('generativelanguage')) return model();
      const fn = /\/rpc\/(\w+)/.exec(u)?.[1];
      const a = JSON.parse(String(init?.body));
      if (fn === 'saas_server_account') return Response.json({ effective: 'pmm' });
      if (fn === 'saas_foil_server_snapshot') return Response.json({ vendors });
      if (fn === 'saas_server_use') units.push(a.p_units);
      if (fn === 'saas_foil_server_save') saved.push(a.p.payload);
      return Response.json(fn === 'saas_server_use' ? 5 : { id: 1 });
    });
  });

  it('saves the run with the brief it answered, and counts it once', async () => {
    const r = await post();
    expect(r).toMatchObject({ status: 200, outcome: { result: 'win', vendor: 'Acme' } });
    expect(units).toEqual([1]);
    expect(saved[0].brief.requirements[0]).toMatchObject({ id: 'R1', text: 'EU hosting' });
  });
  it('gives the run back when a reply skips a vendor, instead of calling it a no', async () => {
    model = () => gemini({ vendors: [verdict('Acme')], preferred: 'Acme' });
    expect(await post()).toMatchObject({ status: 500, error: expect.stringMatching(/not counted/) });
    expect(units).toEqual([1, -1]);
    expect(saved).toEqual([]);
  });
  it('accepts a reply about the only vendor even when it spells the name another way', async () => {
    vendors = [vendor('Acme')];
    model = () => gemini({ vendors: [{ ...verdict('Acme'), vendor: 'Acme, Inc.' }], preferred: 'Acme' });
    expect((await post()).status).toBe(200);
  });
  it('says the model is busy, and gives the run back, when every try is refused', async () => {
    model = () => new Response('', { status: 429 });
    expect(await post()).toMatchObject({ status: 503, error: expect.stringMatching(/busy.*not counted/) });
    expect(units).toEqual([1, -1]);
  });
});
