import { describe, expect, it } from 'vitest';
import { applyEdit, fillerFor, gaps, EDIT_MIN } from '../api/_lib/edit';
import { answersOf, runList, verdictLabel } from '../src/logic/evidence';
import { answerRows, copyKind, fileName, toCsv, toJson } from '../src/logic/exportRuns';
import { editTests, publishedOnly, type Run, type SavedCopy } from '../src/logic/pageTest';
import type { DraftDeal } from '../src/store/deals';

const deal: DraftDeal = {
  id: 'd', name: 'Acme test', buyer: 'A bank', need: 'A tool', budget: '', statusQuo: '', createdAt: 0,
  vendors: [{ name: 'Acme', url: 'https://acme.example' }],
  requirements: [{ id: 'r1', text: 'Data stays in the EU', owner: 'security_legal', kind: 'must_have' }],
};
const page = 'First paragraph of the page.\nSecond paragraph.';
const base: SavedCopy = { id: 'u:d@1', createdAt: '2026-12-20T10:00:00Z', vendors: [{ name: 'Acme', pages: [{ url: 'https://acme.example', chars: 400, text: page }] }] };
const withEdit = (id: string, filler: boolean): SavedCopy => ({ ...base, id, vendors: [{ name: 'Acme', pages: [{ ...base.vendors[0].pages[0], edit: { of: base.id, at: 'Second paragraph.', how: 'below', text: filler ? fillerFor('Data stays in the EU') : 'We host in Frankfurt.', need: 'r1', owner: 'security_legal', ...(filler ? { filler: true as const } : {}) } }] }] });
const run = (id: number, copy: string, effective: 'met' | 'not_met' | 'unclear', quote: string | null = null, status = effective): Run => ({
  id, snapshotId: copy, createdAt: `2026-12-20T10:${String(id).padStart(2, '0')}:00Z`,
  outcome: { result: effective === 'met' ? 'win' : 'no_decision', vendor: effective === 'met' ? 'Acme' : undefined, why: 'majority', votes: {}, blockers: effective === 'met' ? [] : [{ vendor: 'Acme', requirement: 'r1', owner: 'security_legal', effective }] },
  agents: [{ role: 'security_legal', model: 'm', promptVersion: 'v9', vendors: [{ vendor: 'Acme', fitScore: 1, requirements: [{ id: 'r1', effective, status, quote, url: 'https://acme.example', note: 'n', citation: { status: quote ? 'verified' : 'none' } }] }] }],
});

describe('the evidence tab', () => {
  it('shows the same answer once, with its runs, and blocking answers first', () => {
    const [need] = answersOf([run(3, base.id, 'not_met', 'Hosted in the US'), run(1, base.id, 'met', 'EU hosting'), run(2, base.id, 'not_met', 'Hosted in the US')], 'Acme', 'security_legal', deal.requirements);
    expect(need.answers).toHaveLength(2);
    expect(need.answers[0]).toMatchObject({ blocks: true, verdict: 'not_met', runs: [2, 3], found: true });
    expect(need.answers[1]).toMatchObject({ blocks: false, runs: [1] });
  });
  it('says when a yes did not count', () => {
    const [need] = answersOf([run(1, base.id, 'unclear', null, 'met')], 'Acme', 'security_legal', deal.requirements);
    expect(need.answers[0].downgraded).toBe(true);
  });
  it('names runs and verdicts in plain words', () => {
    expect(runList([1])).toBe('Run 1');
    expect(runList([1, 2, 3, 5])).toBe('Runs 1 to 3 and 5');
    expect(runList([1, 2, 4])).toBe('Runs 1, 2 and 4');
    expect(verdictLabel('deal_breaker', 'met')).toBe('Not a problem');
    expect(verdictLabel('must_have', 'unclear')).toBe('The page does not say');
  });
});

describe('the empty paragraph', () => {
  it('names the need, claims nothing and is long enough to test', () => {
    const text = fillerFor('Data stays “in the [EU]”. ');
    expect(text).toContain('“Data stays');
    expect(gaps(text)).toEqual([]);
    expect(text.length).toBeGreaterThan(EDIT_MIN);
    expect(applyEdit(page, { at: 'Second paragraph.', how: 'below', text })).toContain(text);
  });
  it('is kept apart from the edits', () => {
    const copies = [base, withEdit('e1', false), withEdit('f1', true)];
    const runs = [run(1, base.id, 'not_met'), run(2, 'e1', 'met', 'q'), run(3, 'f1', 'not_met')];
    expect(publishedOnly(copies)).toEqual([base]);
    expect(editTests(copies, runs, base, deal).map((t) => t.id)).toEqual(['e1']);
    const [check] = editTests(copies, runs, base, deal, true);
    expect(check).toMatchObject({ id: 'f1', before: { k: 1, n: 1 }, after: { k: 1, n: 1 }, call: 'early' });
  });
});

describe('the download', () => {
  const copies = [base, withEdit('e1', false), withEdit('f1', true)];
  it('has one row for each answer', () => {
    const rows = answerRows([run(1, base.id, 'not_met', 'Hosted in the US'), run(2, 'e1', 'met', 'q')], copies, deal);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ copy: 'published page', buyer: 'Security & legal', need: 'Data stays in the EU', buyers_own_need: 'yes', answer: 'not_met', quote_found_on_page: 'yes', model: 'm', prompt_version: 'v9', decision: 'no vendor chosen' });
    expect(rows[1].copy).toBe('unpublished edit');
    expect(copyKind(copies[2])).toBe('filler check');
  });
  it('keeps page text from running as a formula, and keeps commas and quotes in one cell', () => {
    const rows = answerRows([run(1, base.id, 'not_met', '=HYPERLINK("http://x","y")'), run(2, base.id, 'not_met', 'Fast, "safe"\nand small')], copies, deal);
    const csv = toCsv(rows);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"",""y"")"`);
    expect(csv).toContain('"Fast, ""safe""\nand small"');
    expect(csv.split('\r\n')).toHaveLength(3);
  });
  it('leaves the page text out of the JSON', () => {
    const json = toJson([run(1, base.id, 'not_met')], copies, deal);
    expect(json).not.toContain('First paragraph of the page');
    expect(JSON.parse(json).copies.map((c: { kind: string }) => c.kind)).toEqual(['published page', 'unpublished edit', 'filler check']);
    expect(fileName('Acme: prices & plans!', 'csv')).toBe('foil-acme-prices-plans.csv');
  });
});
