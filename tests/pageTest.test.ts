import { describe, expect, it } from 'vitest';
import { example } from '../src/data/example';
import lab from '../src/data/lab.json';
import quotes from '../src/data/example-quotes.json';
import { nameFromPage, normalisePage, safeNext } from '../src/logic/firstPage';
import { biggestMove, blockingEvidence, buyersFor, summarise, type Effective, type Run } from '../src/logic/pageTest';

const run = (id: number, effective: Effective, quote: string | null, status = 'verified', role = 'procurement'): Run => ({
  id,
  snapshotId: 's',
  createdAt: '',
  outcome: {
    result: effective === 'met' ? 'win' : 'no_decision',
    vendor: effective === 'met' ? 'Acme' : undefined,
    why: effective === 'met' ? 'majority' : 'no_eligible_vendor',
    blockers: effective === 'met' ? [] : [{ vendor: 'Acme', requirement: 'R1', owner: 'procurement', effective }],
    votes: {},
  },
  agents: [{ role, vendors: [{ vendor: 'Acme', fitScore: 1, requirements: [{ id: 'R1', effective, quote, url: 'https://acme.com', citation: { status } }] }] }],
});
const reqs = [
  { id: 'R1', text: 'Fixed price', owner: 'procurement', kind: 'must_have' as const },
  { id: 'R2', text: 'EU hosting', owner: 'security_legal', kind: 'must_have' as const },
];

describe('normalisePage', () => {
  it('accepts addresses the way people type them', () => {
    expect(normalisePage(' acme.com/pricing ')).toBe('https://acme.com/pricing');
    expect(normalisePage('http://www.acme.co.uk')).toBe('http://www.acme.co.uk/');
  });
  it('refuses what is not a public page', () => {
    for (const bad of ['', 'acme', 'localhost', 'http://127.0.0.1', 'acme.com:8080', 'javascript:alert(1)', 'ftp://acme.com', 'my page.com', 'a@acme.com']) expect(normalisePage(bad), bad).toBeNull();
  });
  it('guesses a name from the domain', () => {
    expect(nameFromPage('https://www.acme.com/x')).toBe('Acme');
    expect(nameFromPage('https://app.acme.co.uk/')).toBe('Acme');
  });
});

describe('page test result', () => {
  it('never shows a sentence that satisfied the buyer as the reason they blocked', () => {
    const runs = [run(1, 'met', 'We have fixed prices.'), run(2, 'met', 'We have fixed prices.'), run(3, 'not_met', 'Pay per event.')];
    expect(blockingEvidence(runs, 'Acme', 'R1', 'procurement').quote?.text).toBe('Pay per event.');
  });
  it('ignores unchecked quotes and other buyers', () => {
    expect(blockingEvidence([run(1, 'not_met', 'Invented.', 'not_found'), run(2, 'not_met', 'Other buyer.', 'verified', 'champion')], 'Acme', 'R1', 'procurement').quote).toBeNull();
  });
  it('names the buyer whose answer moved most, and says when nobody moved', () => {
    const before = [run(3, 'not_met', null), run(4, 'not_met', null)];
    const after = [run(1, 'met', null), run(2, 'met', null)];
    const moved = biggestMove(buyersFor(after, 'Acme', reqs, before));
    expect(moved?.was).toEqual({ k: 2, n: 2 });
    expect(moved?.blocked).toEqual({ k: 0, n: 2 });
    expect(biggestMove(buyersFor(after, 'Acme', reqs, after))).toBeNull();
    expect(biggestMove(buyersFor(after, 'Acme', reqs))).toBeUndefined();
  });

  it('counts blocks per buyer and compares with the earlier copy', () => {
    const b = buyersFor([run(1, 'not_met', null), run(2, 'met', null)], 'Acme', reqs, [run(3, 'unclear', null)]);
    expect(b[0]).toMatchObject({ id: 'procurement', blocked: { k: 1, n: 2 } });
    expect(b[0].needs[0].was).toEqual({ k: 1, n: 1 });
    expect(b[1]).toMatchObject({ id: 'security_legal', blocked: { k: 0, n: 2 } });
    // The page was read before and never blocked: no excuse is shown for a problem that is not there.
    const ok = buyersFor([run(1, 'met', 'We have fixed prices.')], 'Acme', reqs, [run(3, 'unclear', null)]);
    expect(ok[0].needs[0].note).toBeUndefined();
    expect(ok[0].needs[0].quote).toBeNull();
    expect(summarise([run(1, 'not_met', null), run(2, 'met', null)])).toMatchObject({ n: 2, none: 1 });
  });
});

describe('labelled example', () => {
  it('matches the published experiment', () => {
    const b = example('before');
    const a = example('after');
    const of = (x: typeof a, id: string) => x.buyers.find((y) => y.id === id)!.blocked;
    expect(of(b, 'technical_evaluator')).toEqual({ k: 16, n: 20 });
    expect(of(a, 'technical_evaluator')).toEqual({ k: 0, n: 18 });
    expect(of(b, 'procurement')).toEqual({ k: 14, n: 20 });
    expect(of(a, 'procurement')).toEqual({ k: 17, n: 18 });
    expect([b.none, a.none]).toEqual([20, 17]);
  });
  it('quotes a sentence for every blocking buyer, backed by every published block', () => {
    const rows = lab.ab.rows.slice(0, 2);
    expect([quotes.before.technical_evaluator.blocks, quotes.before.procurement.blocks]).toEqual(rows.map((r) => r.before.k));
    expect(quotes.after.procurement.blocks).toBe(rows[1].after.k);
    for (const v of ['before', 'after'] as const)
      for (const b of example(v).buyers) for (const n of b.needs) expect(!!n.quote, `${v} ${b.id}`).toBe(n.blocked.k > 0);
  });
});

describe('where sign-in sends people', () => {
  it('stays on this site', () => {
    expect(safeNext('/deals/new?x=1', '/deals')).toBe('/deals/new?x=1');
    for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)']) expect(safeNext(bad, '/deals'), String(bad)).toBe('/deals');
  });
});
