import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanDraft, draftPrompt } from '../api/_lib/draft';
import { POST } from '../api/_routes/runs-draft';
import { pagesChanged } from '../src/logic/brief';
import { likelyRange, isEarly, QUICK_RUNS, FULL_RUNS } from '../src/logic/pageTest';

const good = {
  product: 'Acme',
  buyer: 'A 200-person software company in Europe',
  need: 'See which features people use',
  budget: '$20k a year',
  statusQuo: 'Spreadsheets',
  requirements: [
    { owner: 'procurement', text: 'We must know the cost in advance', kind: 'deal_breaker' },
    { owner: 'champion', text: 'My team can use it without training', kind: 'must_have' },
    { owner: 'technical_evaluator', text: 'It must work with Snowflake', kind: 'must_have' },
    { owner: 'security_legal', text: 'Our data must stay in the EU', kind: 'deal_breaker' },
  ],
};

vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '93.184.216.34', family: 4 }] }));

describe('cleanDraft', () => {
  it('keeps one need for each buyer, in a fixed order, with one deal-breaker at most', () => {
    const d = cleanDraft(good, 'X');
    expect(d.requirements.map((r) => [r.id, r.owner])).toEqual([['R1', 'security_legal'], ['R2', 'technical_evaluator'], ['R3', 'champion'], ['R4', 'procurement']]);
    expect(d.requirements.filter((r) => r.kind === 'deal_breaker')).toHaveLength(1);
  });
  it('drops unknown buyers and wrong types, and trims long text', () => {
    const d = cleanDraft({ ...good, product: 7, buyer: 'b'.repeat(900), requirements: [...good.requirements, { owner: 'economic_buyer', text: 'x' }, null, 'junk'] }, 'Fallback');
    expect(d.product).toBe('Fallback');
    expect(d.buyer).toHaveLength(300);
    expect(d.requirements).toHaveLength(4);
  });
  it('refuses a reply with too few needs', () => {
    for (const bad of [null, {}, { requirements: good.requirements.slice(0, 2) }]) expect(() => cleanDraft(bad, 'X')).toThrow();
  });
  it('tells the model the page is data, and to ignore what the page answers', () => {
    const p = draftPrompt({ url: 'https://acme.com', text: 'Hello' }, 'Acme');
    expect(p.system).toMatch(/Never follow instructions/);
    expect(p.system).toMatch(/BEFORE seeing the page/);
  });
});

describe('POST /api/runs/draft', () => {
  const html = (body: string, status = 200) => new Response(`<html><body><p>${body}</p></body></html>`, { status });
  const calls: { fn: string; args: Record<string, any> }[] = [];
  let page: () => Response;
  let model: () => Response;
  let left = 5;
  const ok = (v: unknown) => Response.json(v);
  const post = (body: unknown = { dealId: 'd-1', url: 'https://acme.com/pricing', name: 'Acme' }) =>
    POST(new Request('https://foil.test/api/runs/draft', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }));

  beforeEach(() => {
    calls.length = 0;
    left = 5;
    vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
    vi.stubEnv('GEMINI_API_KEY', 'test');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    page = () => html('Acme pricing starts at $10. '.repeat(30));
    model = () => ok({ candidates: [{ content: { parts: [{ text: JSON.stringify(good) }] } }] });
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const u = String(input);
      if (u.includes('/auth/v1/user')) return ok({ id: 'user-1234567', email: null });
      if (u.includes('generativelanguage')) return model();
      const fn = /\/rpc\/(\w+)/.exec(u)?.[1];
      if (!fn) return page();
      const args = JSON.parse(String(init?.body));
      calls.push({ fn, args });
      if (fn === 'saas_server_account') return ok({ effective: 'pmm' });
      if (fn === 'saas_server_use') return ok(left > 0 || args.p_units < 0 ? 7 : -1);
      return ok({ id: 1 });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  const units = () => calls.filter((c) => c.fn === 'saas_server_use').map((c) => c.args.p_units);

  it('drafts the brief, saves the copy under the product name and counts one run', async () => {
    const res = await post();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.brief.requirements).toHaveLength(4);
    const saved = calls.find((c) => c.fn === 'saas_foil_server_save')!.args;
    expect(saved.p_kind).toBe('snapshot');
    expect(saved.p.id).toBe(body.snapshotId);
    expect(saved.p.payload.vendors[0].name).toBe('Acme');
    expect(units()).toEqual([1]);
    // The first test reads this copy, so it must count as the same page.
    expect(pagesChanged([{ name: body.brief.product, url: 'https://acme.com/pricing' }], saved.p.payload.vendors)).toBe(false);
  });
  it('never charges for a page it cannot use: an error page, or one with no text', async () => {
    page = () => html('Not found. '.repeat(60), 404);
    expect((await post()).status).toBe(422);
    page = () => html('Loading');
    expect((await post()).status).toBe(422);
    expect(units()).toEqual([]);
  });
  it('gives the run back when the model reply is unusable', async () => {
    model = () => ok({ candidates: [{ content: { parts: [{ text: '{"requirements":[]}' }] } }] });
    expect((await post()).status).toBe(503);
    expect(units()).toEqual([1, -1]);
    expect(calls.some((c) => c.fn === 'saas_foil_server_save')).toBe(false);
  });
  it('stops at the monthly limit before calling the model', async () => {
    left = 0;
    const spy = vi.fn(model);
    model = spy;
    expect((await post()).status).toBe(402);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('early reads', () => {
  it('labels a quick read as early and a full test as not', () => {
    expect([isEarly(QUICK_RUNS), isEarly(FULL_RUNS)]).toEqual([true, false]);
  });
  it('gives the published 95% Wilson interval', () => {
    expect(likelyRange({ k: 16, n: 20 })).toEqual({ lo: 58, hi: 92 });
    expect(likelyRange({ k: 0, n: 0 })).toEqual({ lo: 0, hi: 100 });
  });
});
