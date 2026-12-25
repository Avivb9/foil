import { AB, BASELINE, BRIEF, DESKS, VENDORS, fmtP } from './committee';
import type { BuyerResult, Need } from '../logic/pageTest';

/**
 * The labelled example, shaped like a real page test. Every count comes from lab.json.
 * The published data keeps verdicts, not page quotes, so the "before" view has none.
 */
export type Version = 'before' | 'after';

const [warehouseTitle, warehouseText, pricingTitle, pricingText] = AB.insert.split('\n');
export const ADDED = { warehouse: { title: warehouseTitle, text: warehouseText }, pricing: { title: pricingTitle, text: pricingText } };

const win = AB.rows.find((r) => r.label === `${AB.vendor} wins the deal`)!;
export const EXAMPLE_KINDS = Object.fromEntries(BRIEF.requirements.map((r) => [r.id, r.kind])) as Record<string, 'must_have' | 'deal_breaker'>;

export function example(version: Version) {
  const after = version === 'after';
  const buyers: BuyerResult[] = DESKS.filter((d) => d.req)
    .map((d) => {
      const before = { k: d.before.k, n: d.before.n };
      // Security and champion were not listed in the before/after rows of lab.json; the published
      // report (docs/AB-POSTHOG-PROOF.md) has both at 0 of 18.
      const now = after ? (d.after ? { k: d.after.k, n: d.after.n } : { k: 0, n: win.after.n }) : before;
      const need: Need = { id: d.req!, text: BRIEF.requirements.find((r) => r.id === d.req)!.text, blocked: now };
      if (d.after) {
        if (after) need.was = before;
        if (d.id === 'technical_evaluator') need.note = after ? 'The new warehouse paragraph answered it.' : 'The page did not convince them. One paragraph was then added to answer this.';
        else
          need.note = after
            ? `The new pricing paragraph did not help. Blocks went up, though with this few runs the rise could still be chance (${fmtP(d.after.p)}).`
            : 'The page did not convince them. One paragraph was then added to answer this.';
      }
      return { id: d.id, blocked: now, needs: [need] };
    })
    .sort((a, b) => b.blocked.k - a.blocked.k);
  return {
    vendor: AB.vendor,
    n: after ? win.after.n : BASELINE.noDecision.n,
    vendors: [AB.vendor, ...VENDORS.filter((v) => v !== AB.vendor)].map((name) => ({ name, chosen: name === AB.vendor ? (after ? win.after.k : win.before.k) : 0 })),
    none: after ? win.after.n - win.after.k : BASELINE.noDecision.k,
    buyers,
  };
}
