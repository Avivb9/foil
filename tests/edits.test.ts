import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyEdit, gaps, lineOf, placeFor, type PageEdit } from '../api/_lib/edit';
import { fisher } from '../api/_lib/stats';
import { gapUnknown } from '../api/_lib/suggest';
import { POST as editRoute } from '../api/_routes/runs-edit';
import { POST as suggestRoute } from '../api/_routes/runs-suggest';
import { callIt, editTests, earlierRuns, inTurns, publishedOnly, runsToCall, type Run, type SavedCopy } from '../src/logic/pageTest';
import type { DraftDeal } from '../src/store/deals';

const LINES = [
  'TITLE: Acme',
  'Acme helps teams ship faster with less work every week.',
  'We host customer data in several regions around the world.',
  'Plans start at $49 a month for five seats.',
  'We host customer data in several regions around the world.',
  'Talk to sales',
];
const TEXT = LINES.join('\n');
const NEW = 'We host customer data only in Frankfurt, so EU data stays in the EU.';
const own = { url: 'https://acme.com/', status: 200, fetchedAt: '', sha256: 'a', chars: TEXT.length, text: TEXT, truncated: false, fullChars: TEXT.length };
const rival = { ...own, url: 'https://bolt.com/', sha256: 'b' };
const BASE = 'user-123:d-1@2026-12-25T100000-abcdef0123';
const brief = { requirements: [{ id: 'R1', text: 'Customer data hosted in the EU', owner: 'security_legal', kind: 'deal_breaker' as const }] };

describe('changing one paragraph', () => {
  it('changes that paragraph and nothing else', () => {
    const out = applyEdit(TEXT, { at: LINES[1], how: 'replace', text: NEW })!.split('\n');
    expect(out).toHaveLength(LINES.length);
    expect(out.flatMap((l, i) => (l === LINES[i] ? [] : [i]))).toEqual([1]);
  });
  it('covers both copies of a line that the page holds twice', () => {
    expect(applyEdit(TEXT, { at: LINES[2], how: 'replace', text: NEW })!.split('\n')).toEqual([LINES[0], LINES[1], NEW, LINES[3], NEW, LINES[5]]);
  });
  it('adds a paragraph once, right below the place chosen', () => {
    expect(applyEdit(TEXT, { at: LINES[2], how: 'below', text: NEW })!.split('\n')).toEqual([...LINES.slice(0, 3), NEW, ...LINES.slice(3)]);
  });
  it('refuses a line that is not on the page, and the page title', () => {
    expect(applyEdit(TEXT, { at: 'Something else', how: 'replace', text: NEW })).toBeNull();
    expect(applyEdit(TEXT, { at: LINES[0], how: 'replace', text: NEW })).toBeNull();
  });
  it('finds the line a quote came from, also when it is part of a line or runs over two', () => {
    expect(lineOf(TEXT, 'data in several regions')).toBe(LINES[2]);
    expect(lineOf(TEXT, `${LINES[2]} ${LINES[3]}`)).toBe(LINES[2]);
    expect(lineOf(TEXT, 'never said this at all')).toBeNull();
  });
  it('puts a new paragraph next to the words closest to the need', () => {
    expect(placeFor('Short\n' + 'We care about design and speed in everything we do here.'.padEnd(70, '.') + '\n' + 'Security reviews happen every quarter and reports are shared.'.padEnd(70, '.'), 'Regular security reviews')).toMatch(/^Security reviews/);
    expect(placeFor('Hi', 'Anything')).toBe('Hi');
  });
});

describe('a drafted paragraph', () => {
  it('turns figures and certificates the page never states into gaps', () => {
    const page = 'Plans start at $49. We support SSO.';
    expect(gapUnknown('SSO is included from $49. We are SOC 2 and store data for 90 days.', page)).toBe('SSO is included from $49. We are [is SOC true?] [add the right figure] and store data for [add the right figure] days.');
    expect(gapUnknown('We store data in [name the 1 region].', page)).toBe('We store data in [name the 1 region].');
    expect(gaps('We store data in [name the region].')).toEqual(['[name the region]']);
  });
});

describe('on the server', () => {
  let saved: { id: string; payload: { parentId: string; vendors: { name: string; pages: (typeof own & { edit?: PageEdit })[] }[] } }[];
  let units: number[];
  let model: () => Response;
  let snap: unknown;
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test');
    vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    saved = [];
    units = [];
    snap = { vendors: [{ name: 'Acme', pages: [own] }, { name: 'Bolt', pages: [rival] }] };
    model = () => Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ paragraph: 'We host your data in the EU only, for 30 days, and you can export it whenever you like.' }) }] } }] });
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const u = String(input);
      if (u.includes('/auth/v1/user')) return Response.json({ id: 'user-1234567', email: null });
      if (u.includes('generativelanguage')) return model();
      const fn = /\/rpc\/(\w+)/.exec(u)?.[1];
      const a = JSON.parse(String(init?.body));
      if (fn === 'saas_server_account') return Response.json({ effective: 'pmm' });
      if (fn === 'saas_foil_server_snapshot') return Response.json(snap);
      if (fn === 'saas_server_use') units.push(a.p_units);
      if (fn === 'saas_foil_server_save') saved.push(a.p);
      return Response.json(fn === 'saas_server_use' ? 5 : { id: 1 });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  const call = async (route: (r: Request) => Promise<Response>, body: unknown) => {
    const p = route(new Request('https://foil.test/x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify(body) }));
    await vi.runAllTimersAsync();
    const res = await p;
    return { status: res.status, ...(await res.json()) };
  };
  const edit = (patch: object = {}, more: object = {}) => call(editRoute, { dealId: 'd-1', snapshotId: BASE, url: own.url, brief, edit: { need: 'R1', at: LINES[2], how: 'replace', text: NEW, ...patch }, ...more });

  it('saves a copy that differs from the published one only in that paragraph, without using a run', async () => {
    const r = await edit();
    expect(r.status).toBe(200);
    expect(r.snapshotId.startsWith(`${BASE}~`)).toBe(true);
    const { payload } = saved[0];
    expect(payload.parentId).toBe(BASE);
    const [mine, other] = payload.vendors;
    expect(other).toEqual({ name: 'Bolt', pages: [rival] });
    const { text, edit: mark, sha256, chars, ...rest } = mine.pages[0];
    const { text: _t, sha256: _s, chars: _c, ...was } = own;
    expect(rest).toEqual(was);
    expect(text.replaceAll(NEW, LINES[2])).toBe(TEXT);
    expect([chars, sha256 === own.sha256]).toEqual([text.length, false]);
    expect(mark).toEqual({ of: BASE, at: LINES[2], how: 'replace', text: NEW, need: 'R1', owner: 'security_legal' });
    expect(units).toEqual([]);
  });
  it('gives the same edit the same copy, so its runs add up', async () => {
    const [a, b, c] = [await edit(), await edit(), await edit({ text: `${NEW} Always.` })];
    expect(a.snapshotId).toBe(b.snapshotId);
    expect(c.snapshotId).not.toBe(a.snapshotId);
  });
  it('refuses gaps, unchanged text, a missing paragraph and a need that is not in the brief', async () => {
    expect(await edit({ text: 'We host customer data in [name the region] only.' })).toMatchObject({ status: 400, error: expect.stringMatching(/square brackets/) });
    expect(await edit({ text: LINES[2] })).toMatchObject({ status: 400, error: expect.stringMatching(/already on your page/) });
    expect(await edit({ at: 'Gone' })).toMatchObject({ status: 409 });
    expect(await edit({ need: 'R9' })).toMatchObject({ status: 400 });
    expect(await edit({}, { dealId: 'd-2' })).toMatchObject({ status: 404 });
    expect(saved).toEqual([]);
  });
  it('never starts from another edit', async () => {
    snap = { vendors: [{ name: 'Acme', pages: [{ ...own, edit: { of: BASE } }] }] };
    expect((await edit()).status).toBe(400);
  });
  it('stops before any run when the buyer would not be shown the new paragraph', async () => {
    const long = Array.from({ length: 60 }, (_, i) => `Customer data hosted in the EU, region ${i}, with security, privacy and compliance terms for every customer.`).join('\n');
    snap = { vendors: [{ name: 'Acme', pages: [{ ...own, text: `${long}\n${'Our office dog is called Biscuit and likes long walks. '.repeat(8).trim()}` }] }] };
    const at = 'Our office dog is called Biscuit and likes long walks. '.repeat(8).trim();
    expect(await edit({ at, text: 'Our office cat is called Pixel and likes short naps. '.repeat(8).trim() })).toMatchObject({ status: 422, error: expect.stringMatching(/No runs were used/) });
  });
  it('drafts a paragraph for one run, and leaves a gap for a figure the page does not hold', async () => {
    expect(await call(suggestRoute, { dealId: 'd-1', snapshotId: BASE, owner: 'security_legal', need: 'EU hosting' })).toMatchObject({ status: 200, text: expect.stringMatching(/for \[add the right figure\] days/) });
    expect(units).toEqual([1]);
  });
  it('gives the run back when the draft fails', async () => {
    model = () => new Response('', { status: 500 });
    expect((await call(suggestRoute, { dealId: 'd-1', snapshotId: BASE, owner: 'security_legal', need: 'EU hosting' })).status).toBe(503);
    expect(units).toEqual([1, -1]);
  });
});

describe('before and after', () => {
  it('matches known values of the exact test', () => {
    expect(fisher(3, 3, 0, 3)).toBeCloseTo(0.1, 6);
    expect(fisher(8, 10, 1, 10)).toBeCloseTo(0.005477, 5);
    expect(fisher(5, 10, 5, 10)).toBeCloseTo(1, 6);
    expect(fisher(0, 20, 0, 20)).toBe(1);
  });
  it('is slow to call a change clear', () => {
    const t = (k: number, n: number) => ({ k, n });
    expect(callIt(t(3, 3), t(0, 5))).toBe('early');
    expect(callIt(t(8, 10), t(2, 10))).toBe('close');
    expect(callIt(t(10, 10), t(2, 10))).toBe('better');
    expect(callIt(t(2, 10), t(10, 10))).toBe('worse');
    expect(callIt(t(14, 20), t(6, 20))).toBe('better');
    expect(callIt(t(14, 20), t(10, 20))).toBe('close');
  });
  it('seldom calls luck a clear change, even when someone looks after 10 and again after 20', () => {
    // Both sides block at the same true rate, so every "clear" is a false alarm.
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let wrong = 0;
    for (let i = 0; i < 3000; i++) {
      const a = Array.from({ length: 20 }, () => random() < 0.5);
      const b = Array.from({ length: 20 }, () => random() < 0.5);
      const at = (n: number) => callIt({ k: a.slice(0, n).filter(Boolean).length, n }, { k: b.slice(0, n).filter(Boolean).length, n });
      if ([10, 20].some((n) => ['better', 'worse'].includes(at(n)))) wrong++;
    }
    expect(wrong / 3000).toBeLessThan(0.05);
  });
  it('asks for the runs each side is missing, and takes turns', () => {
    expect(runsToCall({ k: 3, n: 3 }, { k: 0, n: 5 })).toEqual({ goal: 10, before: 7, after: 5 });
    expect(runsToCall({ k: 3, n: 20 }, { k: 0, n: 10 })).toEqual({ goal: 20, before: 0, after: 10 });
    expect(runsToCall({ k: 3, n: 20 }, { k: 0, n: 20 })).toBeNull();
    expect(inTurns({ id: 'a', n: 1 }, { id: 'b', n: 3 })).toEqual(['a', 'b', 'b', 'b']);
  });

  const deal = { id: 'd-1', name: 'T', buyer: '', need: '', budget: '', statusQuo: '', vendors: [{ name: 'Acme', url: own.url }], requirements: brief.requirements, createdAt: 0 } as DraftDeal;
  const mark: PageEdit = { of: 'base', at: LINES[2], how: 'replace', text: NEW, need: 'R1', owner: 'security_legal' };
  const copy = (id: string, edit?: PageEdit): SavedCopy => ({ id, createdAt: '2026-12-25T10:00:00Z', vendors: [{ name: 'Acme', pages: [{ url: own.url, chars: 500, text: TEXT, edit }] }] });
  const run = (id: number, snapshotId: string, blocks: boolean) =>
    ({ id, snapshotId, createdAt: '2026-12-25T10:00:00Z', outcome: { result: 'no_decision', why: '', votes: {}, blockers: blocks ? [{ vendor: 'Acme', requirement: 'R1', owner: 'security_legal', effective: 'not_met' }] : [] }, agents: [] }) as unknown as Run;

  it('sets an edit next to the page it came from', () => {
    const copies = [copy('base'), copy('e1', mark), copy('e2', { ...mark, need: 'gone' }), copy('other', { ...mark, of: 'old' })];
    const runs = [...Array.from({ length: 10 }, (_, i) => run(i, 'base', true)), ...Array.from({ length: 10 }, (_, i) => run(20 + i, 'e1', false))];
    const tests = editTests(copies, runs, copies[0], deal);
    expect(tests.map((t) => t.id)).toEqual(['e1']);
    expect(tests[0]).toMatchObject({ before: { k: 10, n: 10 }, after: { k: 0, n: 10 }, call: 'better', still: null, harmed: [] });
  });
  it('never mistakes an unpublished edit for the page on the web', () => {
    const copies = [copy('old'), copy('e1', { ...mark, of: 'old' }), copy('new')];
    expect(publishedOnly(copies).map((c) => c.id)).toEqual(['old', 'new']);
    const runs = [run(1, 'old', true), run(2, 'e1', false)];
    expect(earlierRuns(runs, publishedOnly(copies), deal).map((r) => r.id)).toEqual([1]);
  });
});
