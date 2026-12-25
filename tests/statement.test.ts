import { describe, expect, it } from 'vitest';
import { STANDARD } from '../api/_lib/buyers';
import { readAnswer, statementPrompt } from '../api/_lib/statement';
import { readStatementResult } from '../src/logic/statement';
import type { StatementRead } from '../src/logic/types';

const TEXT = 'Acme is product analytics that your whole team can read. Built for software companies with no data team.';

describe('asking about a statement', () => {
  it('uses the same buyers as a page test, with what they always ask for', () => {
    const p = statementPrompt('procurement', 'Acme', TEXT, { procurement: { who: 'Buyer at a hospital', cares: 'Fixed prices', no: 'A demo before a price', v: 4, always: [{ id: 'A1', text: 'A price for three years', said: 'too vague' }] } });
    for (const x of ['Buyer at a hospital', 'Fixed prices', 'A demo before a price', 'A price for three years']) expect(p.system).toContain(x);
    expect(p.system + p.user).not.toContain('too vague');
    expect(statementPrompt('procurement', 'Acme', TEXT).system).toContain(STANDARD.procurement.cares);
  });

  it('keeps only words that are really in the statement', () => {
    const a = (quote: unknown) => readAnswer('champion', { verdict: 'stop', quote, says: 'No.', fix: 'Say more.' }, TEXT).quote;
    expect(a('Your whole team can read')).toBe('Your whole team can read');
    expect(a('trusted by 5,000 teams')).toBeNull();
    expect(a(null)).toBeNull();
  });

  it('refuses an answer without a verdict', () => {
    expect(() => readAnswer('champion', { verdict: 'maybe', says: 'x' }, TEXT)).toThrow();
    expect(() => readAnswer('champion', { verdict: 'stop', says: '' }, TEXT)).toThrow();
  });
});

describe('the answer on screen', () => {
  const read = (statement: string, buyers: string, stops: boolean): StatementRead => ({
    at: '2026-01-01', statement, buyers, model: 'm',
    answers: [{ role: 'champion', buyer: 1, stops: false, quote: null, says: 'Fine.', fix: '' }, { role: 'procurement', buyer: 1, stops, quote: null, says: stops ? 'No price.' : 'Fine.', fix: '' }],
  });

  it('puts the buyer who stops most often first', () => {
    const r = readStatementResult([read('a', '', true), read('a', '', false), read('a', '', true)], { statement: 'a', buyers: '' });
    expect(r.buyers.map((b) => [b.id, b.stops.k, b.stops.n])).toEqual([['procurement', 2, 3], ['champion', 0, 3]]);
    expect(r.buyers[0].answer.says).toBe('No price.');
    expect(r).toMatchObject({ dated: null, versus: null });
  });

  it('says when the answers are about earlier words, or earlier buyers', () => {
    expect(readStatementResult([read('a', '', true)], { statement: 'b', buyers: '' })).toMatchObject({ dated: 'statement', versus: null });
    expect(readStatementResult([read('a', '', true)], { statement: 'a', buyers: 'x' })).toMatchObject({ dated: 'buyers' });
  });

  it('compares new answers with the ones before', () => {
    const r = readStatementResult([read('a', '', true), read('a', '', true), read('b', '', false)], { statement: 'b', buyers: '' });
    expect(r.versus).toBe('statement');
    expect(r.buyers.find((b) => b.id === 'procurement')).toMatchObject({ stops: { k: 0, n: 1 }, was: { k: 2, n: 2 } });
  });

  it('is empty before anyone was asked', () => expect(readStatementResult([], { statement: 'a', buyers: '' })).toMatchObject({ reads: [], buyers: [], dated: null }));
});
