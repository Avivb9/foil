import { describe, expect, it } from 'vitest';
import { applyEdits } from '../api/_lib/fix';
import { cleanBrief, cleanVendors } from '../api/_lib/live';
import { summaryFor, type Session } from '../api/live';

const page = (url: string, text: string) => ({ url, status: 200, fetchedAt: '', sha256: '', chars: text.length, text, truncated: false, fullChars: text.length });

describe('live input validation', () => {
  it('derives retrieval terms from the requirement when none are given', () => {
    const b = cleanBrief({ requirements: [{ text: 'Native Salesforce integration', owner: 'technical_evaluator' }] });
    expect(b.requirements[0].terms).toEqual(['native', 'salesforce', 'integration']);
    expect(b.requirements[0].kind).toBe('must_have');
  });
  it('rejects unknown owners and empty requirements', () => {
    expect(() => cleanBrief({ requirements: [{ text: 'x y z w', owner: 'cfo' }] })).toThrow(/owner/);
    expect(() => cleanBrief({ requirements: [] })).toThrow();
  });
  it('needs at least two vendors, each with a URL or pasted copy', () => {
    expect(() => cleanVendors([{ name: 'A', urls: ['https://a.com'] }])).toThrow();
    expect(() => cleanVendors([{ name: 'A', urls: ['https://a.com'] }, { name: 'B', urls: [] }])).toThrow(/B/);
    const v = cleanVendors([{ name: 'A', urls: ['https://a.com'] }, { name: 'B', urls: [], text: 'copy' }]);
    expect(v[0].yours).toBe(true);
    expect(v[1].text).toBe('copy');
  });
});

describe('applyEdits (counterfactual page)', () => {
  const vendors = [
    { name: 'Us', pages: [page('https://us.com', 'TITLE: Us\nDESCRIPTION: d\nHello'), page('https://us.com/pricing', 'Prices')] },
    { name: 'Them', pages: [page('https://them.com', 'Them copy')] },
  ];
  it('inserts the approved block after the header and leaves everything else byte-identical', () => {
    const out = applyEdits(vendors, [{ vendor: 'Us', url: 'https://us.com', insert: 'Proof\nWe do X.' }]);
    expect(out[0].pages[0].text).toBe('TITLE: Us\nDESCRIPTION: d\nProof\nWe do X.\nHello');
    expect(out[0].pages[1]).toBe(vendors[0].pages[1]);
    expect(out[1]).toBe(vendors[1]);
  });
  it('falls back to the first page when the URL is unknown', () => {
    const out = applyEdits(vendors, [{ vendor: 'Us', url: 'https://elsewhere', insert: 'P' }]);
    expect(out[0].pages[0].text).toContain('P\nHello');
  });
});

describe('push summary', () => {
  it('names what blocks your product and links to the report', () => {
    const s = {
      id: 'abc',
      vendors: [{ name: 'Us', urls: [] }],
      brief: { need: 'Need', requirements: [{ id: 'D1', text: 'Seat pricing', owner: 'procurement' }] },
      baseline: { snapshotId: 'x', outcome: { result: 'no_decision', why: 'no_eligible_vendor', votes: {}, contradictions: [], blockers: [{ vendor: 'Us', requirement: 'D1', owner: 'procurement', effective: 'not_met' }] } },
    } as unknown as Session;
    const sum = summaryFor(s);
    expect(sum.lines.join('\n')).toContain('Procurement on "Seat pricing"');
    expect(sum.link).toMatch(/live\?s=abc$/);
  });
});

import { parseJson } from '../api/_lib/providers';
describe('parseJson repairs small-model slips', () => {
  it('handles trailing commas, fences and raw newlines in strings', () => {
    expect(parseJson<{ a: number[] }>('```json\n{"a":[1,2,],}\n```')).toEqual({ a: [1, 2] });
    expect(parseJson<{ q: string }>('Here: {"q":"line one\nline two"} done')).toEqual({ q: 'line one\nline two' });
  });
});
