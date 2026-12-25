import { beforeEach, describe, expect, it } from 'vitest';
import { buildPrompt, mandateOf, queriesFor, ROLES } from '../api/_lib/agent';
import { briefKey, toBrief } from '../api/_lib/brief';
import { MAX_STANDING, SEATS, STANDARD, cleanPanel, unsaid, versionOf, type Panel } from '../api/_lib/buyers';
import { guessOwner } from '../src/logic/objection';
import { askedIn, resultOn, versionsIn, type Run } from '../src/logic/pageTest';
import { mergeWorkspace, useApp } from '../src/store/app';
import type { DraftDeal } from '../src/store/deals';

const deal: DraftDeal = {
  id: 'd', name: 'T', buyer: 'B', need: 'N', budget: '1', statusQuo: 'S', createdAt: 1,
  vendors: [{ name: 'Acme', url: 'acme.example' }],
  requirements: [{ id: 'R1', text: 'Data stays in the EU', owner: 'security_legal', kind: 'must_have' }],
} as DraftDeal;
const tough: Panel = { security_legal: { who: 'CISO at a bank', cares: 'Where data is stored', no: 'No named data centre', v: 2, always: [] } };
const lost: Panel = { procurement: { ...STANDARD.procurement, v: 2, always: [{ id: 'A1', text: 'A price for three years', said: 'too vague' }] } };

const copy = { id: 's1', vendors: [{ name: 'Acme' }] };
const run = (id: number, buyers: Panel | undefined, blocks: boolean): Run => {
  const brief = toBrief('d', { ...deal, buyers });
  return {
    id, snapshotId: 's1', createdAt: new Date(2026, 0, 1, 0, id).toISOString(), brief,
    outcome: { decision: 'no_decision', why: 'no_majority', votes: {}, blockers: [] },
    agents: SEATS.map((role) => ({ role, vendors: [{ vendor: 'Acme', fitScore: 5, requirements: brief.requirements.map((r) => ({ id: r.id, status: 'met', effective: blocks && r.owner === role ? 'unclear' : 'met', quote: null, url: null, citation: { status: 'none' } })) }] })),
  } as unknown as Run;
};

describe('the five buyers', () => {
  it('asks unchanged buyers with exactly the words Foil was measured with', () => {
    for (const r of SEATS) expect(mandateOf(r, tough)).toBe(r === 'security_legal' ? mandateOf('security_legal', tough) : ROLES[r].mandate);
    const plain = toBrief('d', deal);
    const same = toBrief('d', { ...deal, buyers: { champion: { ...STANDARD.champion, v: 3, always: [] } } });
    expect(buildPrompt('champion', same, ['Acme'], new Map())).toEqual(buildPrompt('champion', plain, ['Acme'], new Map()));
    expect(queriesFor('champion', same)).toEqual(queriesFor('champion', plain));
  });

  it('puts a changed buyer in the prompt, and in what they look for on the page', () => {
    const b = toBrief('d', { ...deal, buyers: tough });
    const { system } = buildPrompt('security_legal', b, ['Acme'], new Map());
    expect(system).toContain('CISO at a bank');
    expect(system).toContain('What makes you say no: No named data centre');
    expect(system).not.toContain(ROLES.security_legal.mandate);
    expect(queriesFor('security_legal', b).at(-1)).toMatchObject({ id: 'buyer', terms: expect.arrayContaining(['centre', 'stored']) });
  });

  it('asks for a lost deal’s need in every test, and never sends what was said', () => {
    const b = toBrief('d', { ...deal, buyers: unsaid(lost) });
    expect(b.requirements.map((r) => [r.id, r.owner, r.kind])).toEqual([['R1', 'security_legal', 'must_have'], ['A1', 'procurement', 'must_have']]);
    expect(JSON.stringify(b)).not.toContain('too vague');
    expect(JSON.stringify(buildPrompt('procurement', toBrief('d', { ...deal, buyers: lost }), ['Acme'], new Map()))).not.toContain('too vague');
  });

  it('treats a changed buyer as a new question, and a buyer changed back as the old one', () => {
    const key = (buyers?: Panel) => briefKey(toBrief('d', { ...deal, buyers }));
    expect(key(tough)).not.toBe(key());
    expect(key(lost)).not.toBe(key());
    expect(key({ security_legal: { ...STANDARD.security_legal, v: 5, always: [] } })).toBe(key());
    expect(key({ security_legal: { ...tough.security_legal!, v: 9 } })).toBe(key(tough));
  });

  it('drops what a panel must not hold', () => {
    const always = Array.from({ length: 9 }, (_, i) => ({ id: `A${i + 1}`, text: `Need number ${i}` }));
    const p = cleanPanel({ procurement: { ...STANDARD.procurement, v: 2, always }, economic_buyer: { ...STANDARD.economic_buyer, v: 2, always }, boss: { who: 'x', cares: 'y', no: 'z', v: 1, always: [] } })!;
    expect(p.procurement!.always).toHaveLength(MAX_STANDING);
    expect(p.economic_buyer?.always ?? []).toHaveLength(0);
    expect(Object.keys(p)).not.toContain('boss');
    expect(cleanPanel('nope')).toBeUndefined();
    expect(versionOf(p, 'champion')).toBe(1);
  });
});

describe('results after a buyer changed', () => {
  const now = { ...deal, buyers: tough };
  const old = [run(1, undefined, false), run(2, undefined, false)];

  it('keeps showing the old answers, marked as dated, until the new buyers are asked', () => {
    const r = resultOn(old, [copy], now);
    expect(r).toMatchObject({ dated: true, versus: null });
    expect(r.runs).toHaveLength(2);
  });

  it('puts the new answers next to the ones before the change', () => {
    const r = resultOn([...old, run(3, tough, true)], [copy], now);
    expect(r).toMatchObject({ dated: false, versus: 'buyers' });
    expect(r.runs.map((x) => x.id)).toEqual([3]);
    expect(r.previous.map((x) => x.id)).toEqual([1, 2]);
    expect(versionsIn(r.runs, 'security_legal')).toEqual([2]);
    expect(versionsIn(r.runs, 'champion')).toEqual([1]);
  });

  it('counts the old runs again when the buyer is changed back', () => {
    const r = resultOn([...old, run(3, tough, true)], [copy], { ...deal, buyers: { security_legal: { ...STANDARD.security_legal, v: 3, always: [] } } });
    expect(r.runs.map((x) => x.id)).toEqual([1, 2]);
    expect(r.dated).toBe(false);
  });

  it('asks a test for the needs in its brief and the ones from lost deals', () => {
    expect(askedIn({ ...deal, buyers: lost }).map((r) => r.id)).toEqual(['R1', 'A1']);
  });
});

describe('the workspace', () => {
  beforeEach(() => useApp.setState({ panel: {} }));
  const s = () => useApp.getState();

  it('saves a new version only when the words change', () => {
    s().setBuyer('champion', STANDARD.champion);
    expect(s().panel).toEqual({});
    s().setBuyer('champion', { ...STANDARD.champion, no: 'Anything that takes a week' });
    expect(s().panel.champion).toMatchObject({ v: 2, no: 'Anything that takes a week' });
    s().setBuyer('champion', STANDARD.champion);
    expect(s().panel.champion?.v).toBe(3);
  });

  it('adds needs from lost deals up to the limit, with their own ids', () => {
    const ids = Array.from({ length: MAX_STANDING + 1 }, (_, i) => s().addStanding(i % 2 ? 'champion' : 'procurement', { text: `Need number ${i}`, said: 'no' }));
    expect(ids).toEqual(['A1', 'A2', 'A3', 'A4', null]);
    s().removeStanding('procurement', 'A1');
    expect(s().panel.procurement?.always.map((n) => n.id)).toEqual(['A3']);
  });

  it('moves buyers set up signed out to a new account, and leaves an account’s own alone', () => {
    const text = (panel: Panel) => JSON.stringify({ state: { spars: [], reports: [], personas: [], panel }, version: 2 });
    expect(JSON.parse(mergeWorkspace(text({}), text(tough))).state.panel).toEqual(tough);
    expect(JSON.parse(mergeWorkspace(text(lost), text(tough))).state.panel).toEqual(lost);
  });
});

describe('who said it', () => {
  it.each([
    ['Legal stopped it, they could not tell where our data is stored', 'security_legal'],
    ['Too expensive once we add more seats', 'procurement'],
    ['Our engineers did not want to maintain another integration', 'technical_evaluator'],
    ['The team found it hard to use and nobody adopted it', 'champion'],
    ['We went with someone else', null],
  ])('%s', (said, who) => expect(guessOwner(said)).toBe(who));
});
