import { describe, expect, it } from 'vitest';
import { cleanPageReport, headline, pageReportToMarkdown, type PageReport } from '../src/logic/pageReport';
import { pack, unpack } from '../src/logic/shareLink';
import type { Report } from '../src/logic/types';
import { DEFAULT_WEIGHTS } from '../src/logic/scoring';
import { mergeWorkspace, useApp } from '../src/store/app';

const report = (over: Partial<PageReport['result']> = {}): PageReport => ({
  id: 'pr1',
  dealId: 'secret-deal-id',
  title: 'Acme page test',
  createdAt: '2026-12-20T10:00:00.000Z',
  createdBy: 'Dana',
  result: {
    vendor: 'Acme',
    n: 20,
    vendors: [{ name: 'Acme', chosen: 6 }],
    none: 14,
    noneWhy: 'a buyer blocked your page',
    buyers: [
      { id: 'security_legal', blocked: { k: 14, n: 20 }, needs: [{ id: 'r1', text: 'Data stays in the EU', blocked: { k: 14, n: 20 }, quote: { text: 'We host in “modern” clouds — naïve', url: 'https://acme.example' } }] },
      { id: 'champion', blocked: { k: 0, n: 20 }, needs: [{ id: 'r2', text: 'Easy | to use', blocked: { k: 0, n: 20 }, quote: null }] },
    ],
    kinds: { r1: 'deal_breaker', r2: 'must_have' },
    versions: {},
    readAt: '2026-12-19T10:00:00.000Z',
    pages: [{ vendor: 'Acme', url: 'https://acme.example' }],
    brief: { buyer: 'A bank', need: 'A safe tool', budget: '', statusQuo: '' },
    models: ['stand-in'],
    checked: 100,
    verified: 97,
    ...over,
  },
});

describe('a page test report', () => {
  it('says who blocks in one sentence', () => {
    expect(headline(report().result)).toBe('Security & legal blocks Acme in 14 of 20 runs.');
    expect(headline(report({ buyers: [report().result.buyers[1]] }).result)).toBe('No buyer blocks Acme in these runs.');
  });
  it('reads well as markdown, and a pipe in a need does not break the table', () => {
    const md = pageReportToMarkdown(report());
    expect(md).toContain('| Security & legal | 14 of 20 | Data stays in the EU | “We host in “modern” clouds — naïve” |');
    expect(md).toContain('Easy / to use');
    expect(md).not.toContain('Early read');
    expect(pageReportToMarkdown(report({ n: 3 }))).toContain('Early read, not a result yet.');
  });
  it('is saved once, however often Share is pressed', () => {
    const { createPageReport } = useApp.getState();
    const a = createPageReport('d1', 'T', report().result);
    expect(createPageReport('d1', 'T', report().result).id).toBe(a.id);
    expect(createPageReport('d1', 'T', report({ n: 21 }).result).id).not.toBe(a.id);
    useApp.getState().renameReport(a.id, 'New name');
    expect(useApp.getState().pageReports.find((r) => r.id === a.id)?.title).toBe('New name');
    useApp.getState().deleteReport(a.id);
    expect(useApp.getState().pageReports.some((r) => r.id === a.id)).toBe(false);
  });
  it('moves to the account when it was made signed out', () => {
    const ws = (pageReports: unknown[]) => JSON.stringify({ state: { spars: [], reports: [], personas: [], pageReports }, version: 2 });
    const merged = JSON.parse(mergeWorkspace(ws([{ id: 'a' }]), ws([{ id: 'b' }]))) as { state: { pageReports: { id: string }[] } };
    expect(merged.state.pageReports.map((r) => r.id)).toEqual(['b', 'a']);
  });
});

describe('a share link', () => {
  it('brings the report back, without the ids', async () => {
    const got = await unpack(await pack({ kind: 'page', report: report() }));
    expect(got).toEqual({ kind: 'page', report: { ...report(), id: '', dealId: '' } });
  });
  it('is short enough to send', async () => {
    const needs = Array.from({ length: 8 }, (_, i) => ({ id: `r${i}`, text: `Need number ${i}, written out in a full sentence`, blocked: { k: i, n: 20 }, quote: { text: `The page says something different about point ${i}, with some detail`, url: 'https://acme.example/pricing' } }));
    const code = await pack({ kind: 'page', report: report({ buyers: ['security_legal', 'procurement', 'champion', 'technical_evaluator'].map((id) => ({ id, blocked: { k: 3, n: 20 }, needs })) }) });
    expect(code.length).toBeLessThan(4000);
  });
  it('opens to nothing when it is cut, changed or too big', async () => {
    const code = await pack({ kind: 'page', report: report() });
    expect(await unpack(code.slice(0, -40))).toBeNull();
    expect(await unpack('')).toBeNull();
    expect(await unpack('1notbase64!!')).toBeNull();
    expect(await unpack(`0${btoa('{"kind":"other"}')}`)).toBeNull();
    expect(await unpack(`0${btoa('null')}`)).toBeNull();
    expect(await unpack(`0${'A'.repeat(70_000)}`)).toBeNull();
  });
  it('refuses a small link that unpacks to a huge one', async () => {
    const stream = new Blob([`{"kind":"page","x":"${'a'.repeat(3_000_000)}"}`]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const code = `1${Buffer.from(bytes).toString('base64url')}`;
    expect(code.length).toBeLessThan(60_000);
    expect(await unpack(code)).toBeNull();
  });
  it('cuts what a stranger wrote down to a report', () => {
    const r = cleanPageReport({ title: 7, result: { vendor: 'X'.repeat(500), n: 5, buyers: [{ id: 'champion', blocked: { k: 99, n: 5 }, needs: 'no' }, null], kinds: { r1: 'x' }, edit: { call: 'constructor', text: 'a' }, extra: '<script>' } });
    expect(r?.result.vendor).toHaveLength(80);
    expect(r?.result.buyers[0].blocked).toEqual({ k: 5, n: 5 });
    expect(r?.result.edit).toBeUndefined();
    expect(r?.result.kinds).toEqual({ r1: 'must_have' });
    expect(JSON.stringify(r)).not.toContain('script');
    expect(cleanPageReport({ result: { vendor: 'X', n: 0 } })).toBeNull();
  });
  it('carries a positioning report with its readers and weights', async () => {
    const snapshot = { id: 's', at: '2026-12-20T10:00:00.000Z', company: 'Kestrel', mode: 'tough' as const, personaIds: ['p1'], fields: { target: 'SOC teams', alternatives: 'SIEM', unique: 'fast', value: 'time', category: 'triage' } };
    const full: Report = { id: 'r', sparId: 's', slug: 'x', title: 'Kestrel report', createdAt: '2026-12-20T10:00:00.000Z', createdBy: 'Dana', snapshot, reads: [{ at: '2026-12-20T10:00:00.000Z', statement: 'S', buyers: 'key', model: 'm', answers: [{ role: 'champion', buyer: 2, stops: true, quote: null, says: 'Why you?', fix: '' }] }] };
    const got = await unpack(await pack({ kind: 'positioning', report: full, personas: [{ id: 'p1', name: 'Noa', role: 'CFO', lens: 'budget', bio: '', color: '#112233', enabled: true }], weights: DEFAULT_WEIGHTS }));
    expect(got?.kind).toBe('positioning');
    if (got?.kind !== 'positioning') return;
    expect(got.report.snapshot.fields).toEqual(snapshot.fields);
    expect(got.personas[0].name).toBe('Noa');
    expect(got.report.reads?.[0].answers[0].says).toBe('Why you?');
    expect(got.report.id + got.report.sparId + got.report.slug).toBe('');
  });
});
