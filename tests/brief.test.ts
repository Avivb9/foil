import { describe, expect, it } from 'vitest';
import { blankNeed, briefChanged, checkBrief, nextNeedId, pagesChanged, type BriefFields } from '../src/logic/brief';
import { runsOf, type Run } from '../src/logic/pageTest';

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
  it('leaves runs made with an older brief out of the result', () => {
    const run = (id: number, createdAt: string) => ({ id, snapshotId: 's', createdAt }) as Run;
    const runs = [run(1, '2026-12-01T10:00:00Z'), run(2, '2026-12-01T12:00:00Z')];
    expect(runsOf(runs, 's')).toHaveLength(2);
    expect(runsOf(runs, 's', Date.parse('2026-12-01T11:00:00Z')).map((r) => r.id)).toEqual([2]);
    expect(runsOf(runs, 'other')).toEqual([]);
  });
});
