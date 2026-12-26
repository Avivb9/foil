// A hard limit on what Foil spends on AI models in one month, for all customers together.
// Each call first takes the most it could cost out of the month's budget, then gives back what it
// did not use, so many calls at once cannot go past the limit. Only a call that is cut off and tried
// again can go over it, by about two cents.
// Set FOIL_AI_BUDGET_USD after applying supabase/foil_charge.sql. Without it there is no limit.
import { rpc, secret } from '../_saas.js';

/**
 * US dollars for a million tokens in, and a million out. Thinking counts as out.
 * From https://aistudio.google.com/docs/pricing, December 2026. Check it when the model changes.
 */
const PRICE: Record<string, readonly [number, number]> = { 'gemini-3.5-flash-lite': [0.3, 2.5] };
/** A model with no price here counts as an expensive one: the limit may come too early, never too late. */
const UNKNOWN = [5, 30] as const;
/** More than any reply so far: the average is about 1,200 tokens. */
const LONGEST_REPLY = 6_000;

/** Millionths of a dollar. A dollar price for a million tokens is the same number of these for one token. */
export function cost(model: string, tokensIn: number, tokensOut: number): number {
  const [i, o] = PRICE[model] ?? UNKNOWN;
  return Math.ceil(tokensIn * i + tokensOut * o);
}

/** This month's limit in millionths of a dollar, or null without one. 0 stops every call. */
export function budget(): number | null {
  const set = process.env.FOIL_AI_BUDGET_USD?.trim();
  if (!set) return null;
  const usd = Number(set.replace(/[$,\s]/g, ''));
  if (usd >= 0) return Math.round(usd * 1e6);
  // A typing mistake must not turn the limit off.
  console.error(`FOIL_AI_BUDGET_USD is not a number: ${set}. No AI calls are made until it is.`);
  return 0;
}

/** Written for the customer. Nothing was spent and nothing is counted. */
export class BudgetError extends Error {
  constructor() {
    super('Foil has reached its own monthly limit for AI, so new runs are paused. This one was not counted. Email hello@avivbraun.com to get going again, or come back on the 1st.');
  }
}

export interface Meter {
  /** The reply came, with the tokens the provider counted. */
  used(tokensIn: number | null, tokensOut: number | null): void;
  /** No reply came, but the provider may still charge for it. */
  lost(): void;
  close(): Promise<void>;
}

/** Takes one call out of the budget. Null when there is no limit. Throws BudgetError when the month is spent. */
export async function openMeter(model: string, chars: number): Promise<Meter | null> {
  const cap = budget();
  if (cap === null) return null;
  // Two characters a token is far more tokens than English needs, and close to what some other languages do.
  const most = cost(model, chars / 2, LONGEST_REPLY);
  const month = new Date().toISOString().slice(0, 7);
  const add = (micros: number, limit: number | null) => rpc<number>('saas_foil_server_spend', { p_secret: secret(), p_month: month, p_micros: micros, p_cap: limit });
  if (cap === 0 || (await add(most, cap)) < 0) {
    console.error(`AI budget reached for ${month}: $${(cap / 1e6).toFixed(2)}`);
    throw new BudgetError();
  }
  let spent = 0;
  return {
    used: (i, o) => (spent += i === null || o === null ? most : cost(model, i, o)),
    lost: () => (spent += most),
    // When this fails, the whole amount stays counted. That errs on the safe side.
    close: () => add(spent - most, null).then(() => undefined, (e) => console.error(e)),
  };
}
