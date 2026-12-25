import { describe, expect, it } from 'vitest';
import { blankNeed, briefChanged, checkBrief, nextNeedId, pagesChanged, type BriefFields } from '../src/logic/brief';
import { toBrief } from '../api/_lib/brief';
import { earlierRuns, runsOf, type Run } from '../src/logic/pageTest';
import type { DraftDeal } from '../src/store/deals';

const base: BriefFields = {
  name: 'Acme page test',
  buyer: '',
  need: '',
  budget: '',
  statusQuo: '',
  vendors: [{ name: 'Acme', url: 'acme.com/pricing' }, { name: '', url: '' }],
  requirements: [{ id: 'R1', text: ' EU hosting ', owner: 'security_legal', kind: 'must_have' }, { id: 'R2', text: '', owner: 'champion', kind: 'must_have' }],
};

describe('checkBrief', () => {
  it('cleans a valid brief and drops empty rows', () => {
    const { errors, clean } = checkBrief(base);
    expect(errors).toEqual({});
    expect(clean.vendors).toEqual([{ name: 'Acme', url: 'https://acme.com/pricing' }]);
    expect(clean.requirements).toEqual([{ id: 'R1', text: 'EU hosting', owner: 'security_legal', kind: 'must_have' }]);
  });
  it('asks for your own page, and reports errors in reading order', () => {
    const { errors } = checkBrief({ ...base, name: '', vendors: [{ name: '', url: '' }], requirements: [blankNeed([])] });
    expect(Object.keys(errors)).toEqual(['v0-name', 'v0-url', 'name', 'need-R1']);
  });
  it('rejects a bad address, a half-filled competitor and a repeated name', () => {
    expect(checkBrief({ ...base, vendors: [{ name: 'Acme', url: 'acme' }] }).errors).toHaveProperty('v0-url');
    expect(checkBrief({ ...base, vendors: [base.vendors[0], { name: 'Bolt', url: '' }] }).errors).toHaveProperty('v1-url');
    expect(checkBrief({ ...base, vendors: [base.vendors[0], { name: 'acme ', url: 'b.com' }] }).errors).toHaveProperty('v1-name');
  });
  it('accepts up to three pages for one vendor', () => {
    expect(checkBrief({ ...base, vendors: [{ name: 'Acme', url: 'a.com/x, a.com/y a.com/z' }] }).clean.vendors[0].url).toBe('https://a.com/x, https://a.com/y, https://a.com/z');
    expect(checkBrief({ ...base, vendors: [{ name: 'Acme', url: 'a.com b.com c.com d.com' }] }).errors).toHaveProperty('v0-url');
  });
});

describe('editing a brief', () => {
  it('never gives a new need the id of one still in the form', () => {
    expect(nextNeedId([{ id: 'R1' }, { id: 'R3' }])).toBe('R4');
  });
  it('knows which edits make older runs out of date', () => {
    expect(briefChanged(base, { ...base, name: 'Other', vendors: [] })).toBe(false);
    expect(briefChanged(base, { ...base, budget: '$1' })).toBe(true);
  });
  it('notices when the saved copy no longer covers the listed pages', () => {
    const read = [{ name: 'Acme', pages: [{ url: 'https://acme.com/a' }, { url: 'https://acme.com/b' }] }];
    expect(pagesChanged([{ name: 'Acme', url: 'https://acme.com/a, https://acme.com/b' }], read)).toBe(false);
    expect(pagesChanged([{ name: 'Acme', url: 'https://acme.com/a' }], read)).toBe(true);
  });
});

describe('which runs belong to a result', () => {
  const deal: DraftDeal = { ...base, id: 'd-1', createdAt: 0 };
  const run = (id: number, extra: Partial<Run> = {}) => ({ id, snapshotId: 's', createdAt: '2026-12-01T12:00:00Z', brief: toBrief(deal.id, deal), ...extra }) as Run;
  const ids = (runs: Run[]) => runs.map((r) => r.id);

  it('counts only runs that answered the brief on screen, and counts them again when an edit is undone', () => {
    const other = { ...deal, budget: '$1', updatedAt: Date.parse('2026-12-02T00:00:00Z') };
    const runs = [run(1), run(2, { brief: toBrief(other.id, other) })];
    expect(ids(runsOf(runs, 's', deal))).toEqual([1]);
    expect(ids(runsOf(runs, 's', other))).toEqual([2]);
    expect(ids(runsOf(runs, 's', { ...deal, updatedAt: Date.parse('2026-12-03T00:00:00Z') }))).toEqual([1]);
    expect(runsOf(runs, 'other', deal)).toEqual([]);
  });
  it('goes by time for old runs that did not keep their brief', () => {
    const runs = [run(1, { brief: undefined, createdAt: '2026-12-01T10:00:00Z' }), run(2, { brief: undefined })];
    expect(ids(runsOf(runs, 's', deal))).toEqual([1, 2]);
    expect(ids(runsOf(runs, 's', { ...deal, updatedAt: Date.parse('2026-12-01T11:00:00Z') }))).toEqual([2]);
  });
  it('compares with the last earlier copy that has matching runs, and never with a page under another name', () => {
    const copy = (id: string, name = 'Acme') => ({ id, vendors: [{ name }] });
    const runs = [run(1, { snapshotId: 'a' }), run(2, { snapshotId: 'c' }), run(3, { snapshotId: 'd' })];
    expect(ids(earlierRuns(runs, [copy('a'), copy('b'), copy('d')], deal))).toEqual([1]);
    expect(ids(earlierRuns(runs, [copy('a'), copy('c', 'Bolt'), copy('d')], deal))).toEqual([1]);
    expect(earlierRuns(runs, [copy('d')], deal)).toEqual([]);
  });
});
