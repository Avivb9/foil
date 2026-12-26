// Server helpers shared by this product's /api routes: who is calling, their
// account, usage limits, and a dependency-free Stripe client.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { runLimit, testLimit } from './_lib/plans.js';

export const PRODUCT = 'foil';
export const TRIAL_DAYS = 14;
/** Plans that can be bought. What each includes is in api/_lib/plans.ts. */
export const PAID_PLANS = ['pmm', 'team'];

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'https://luytidaiucfrofhprwkn.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ieK4veyMvmxM9uflwSquxQ_AMsMqGPg';

export interface ServerAccount {
  userId: string;
  email: string | null;
  name: string;
  plan: string;
  status: string;
  billing: 'monthly' | 'annual';
  effective: string;
  trialEndsAt: string | null;
  trialExpired: boolean;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export const fail = (error: string, status = 400) => json({ error }, status);

export function secret(): string {
  const s = process.env.SAAS_SERVER_SECRET;
  if (!s || s.length < 32) throw new Error('SAAS_SERVER_SECRET is not set');
  return s;
}

export async function rpc<T>(fn: string, args: Record<string, unknown>, bearer?: string): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${bearer ?? SUPABASE_KEY}` },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`database ${fn} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/** The signed-in user behind a request's Bearer token, checked with Supabase Auth. */
export async function caller(req: Request): Promise<{ id: string; email: string | null; token: string } | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const u = (await res.json()) as { id?: string; email?: string };
  return u.id ? { id: u.id, email: u.email ?? null, token } : null;
}

export const getAccount = (userId: string) => rpc<ServerAccount | null>('saas_server_account', { p_product: PRODUCT, p_secret: secret(), p_user: userId });

export const setBilling = (userId: string, patch: Record<string, unknown>) =>
  rpc<unknown>('saas_server_billing', { p_product: PRODUCT, p_secret: secret(), p_user: userId, p: patch });

export const userByCustomer = (customerId: string) => rpc<string | null>('saas_server_user_by_customer', { p_product: PRODUCT, p_secret: secret(), p_customer: customerId });

/** Reserves units against this month's allowance. Returns the new total, or null if it would go over. */
export async function useUnits(userId: string, units: number, limit: number): Promise<number | null> {
  const n = await rpc<number>('saas_server_use', { p_product: PRODUCT, p_secret: secret(), p_user: userId, p_units: units, p_limit: limit });
  return n < 0 ? null : n;
}

/** Shared workspaces. Needs supabase/foil_teams.sql, so it stays off until someone turns it on. */
export const teamsOn = () => process.env.FOIL_TEAMS === 'on';
/** supabase/foil_charge.sql is applied. The app reads the same setting: with it, deleting a test makes room for a new one. */
export const chargeOn = () => process.env.VITE_CHARGE === 'on';

export interface Gate {
  user: { id: string; email: string | null; token: string };
  account: ServerAccount;
  /** Whose plan pays, and under whom copies and runs are kept: the caller, or the team owner for a shared test. */
  holder: string;
  /** The test belongs to a team. */
  shared: boolean;
  limit: number;
}

/** Signed-in caller on an active paid plan or trial, or an error Response. Give the page test when there is one: it may belong to a team. */
export async function requirePaid(req: Request, dealId?: string): Promise<Gate | Response> {
  const user = await caller(req);
  if (!user) return fail('Sign in first.', 401);
  const holder = dealId && teamsOn() ? await rpc<string | null>('saas_foil_team_holder', { p_secret: secret(), p_user: user.id, p_deal: dealId }) : null;
  if (holder && holder !== user.id) {
    const account = await getAccount(holder);
    if (account?.effective !== 'team') return fail('Shared tests are paused, because your team’s plan has ended. The team owner can renew it under Settings, Billing.', 402);
    return { user, account, holder, shared: true, limit: runLimit(account) };
  }
  const account = await getAccount(user.id);
  if (!account) return fail('Finish setting up your account first.', 403);
  const limit = runLimit(account);
  if (!limit) {
    return fail(account.trialExpired ? 'Your trial has ended. Choose a plan to keep going.' : 'This needs a paid plan or an active trial.', 402);
  }
  return { user, account, holder: user.id, shared: !!holder, limit };
}

/**
 * A refusal when this would be one page test too many for the plan, or null. A test that already has a run
 * always carries on, also after a move to a smaller plan. Shared tests are counted when they are shared.
 */
export async function noRoom(gate: Gate, dealId: string): Promise<Response | null> {
  if (!chargeOn() || gate.shared) return null;
  // When this cannot be checked, the work goes on. Runs are still counted.
  const others = await rpc<number | null>('saas_foil_server_tests', { p_secret: secret(), p_user: gate.user.id, p_deal: dealId }).catch((e) => (console.error(e), null));
  const most = testLimit(gate.account);
  if (others === null || others < most) return null;
  return fail(`Your plan holds ${most} page ${most === 1 ? 'test' : 'tests'} at a time, and you have ${others}. Delete one to make room.`, 402);
}

/** True when a saved copy belongs to this page test. Its id starts with the holder and the test. */
export const isCopyOf = (gate: Gate, dealId: string, snapshotId: string) => snapshotId.startsWith(`${gate.holder.slice(0, 8)}:${dealId}@`);

// ── Stripe, over plain fetch ──
function form(obj: Record<string, unknown>, prefix = '', out = new URLSearchParams()): URLSearchParams {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((item, i) => (typeof item === 'object' ? form(item as Record<string, unknown>, `${key}[${i}]`, out) : out.append(`${key}[${i}]`, String(item))));
    else if (typeof v === 'object') form(v as Record<string, unknown>, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function stripe<T = Record<string, any>>(path: string, params?: Record<string, unknown>, method: 'GET' | 'POST' | 'DELETE' = params ? 'POST' : 'GET'): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  const qs = method === 'GET' && params ? `?${form(params)}` : '';
  const res = await fetch(`https://api.stripe.com/v1/${path}${qs}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: method === 'POST' && params ? form(params) : undefined,
  });
  const body = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(`Stripe: ${body.error?.message ?? res.status}`);
  return body;
}

/** Verifies a Stripe-Signature header (v1 scheme, 5-minute tolerance). */
export function verifyStripe(payload: string, header: string | null, whsec: string, toleranceSec = 300): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]).filter((p) => p.length === 2)) as Record<string, string>;
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = createHmac('sha256', whsec).update(`${t}.${payload}`).digest('hex');
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  return sigs.some((s) => s.length === expected.length && timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

/** Price lookup keys look like `${product}_${plan}_${monthly|annual}`. */
export const lookupKey = (plan: string, billing: 'monthly' | 'annual') => `${PRODUCT}_${plan}_${billing}`;
/** For the customer, when Stripe or this server fails. The reason is in the server log. */
export const BILLING_DOWN = 'Billing did not answer, and nothing was charged. Try again in a minute.';
/** Without a Stripe key nothing can be sold, so say that instead of failing. */
export const canCharge = () => !!process.env.STRIPE_SECRET_KEY;

export interface Subscription {
  id: string;
  customer: string;
  status: string;
  trial_end: number | null;
  /** Newer Stripe versions keep this on the item instead. */
  current_period_end?: number | null;
  cancel_at_period_end: boolean;
  metadata?: Record<string, string>;
  items: { data: { current_period_end?: number | null; price: { lookup_key: string | null; metadata?: Record<string, string> } }[] };
}
/** The plan a subscription pays for, or null when it is not one of ours. One Stripe account sells several products. */
export function planOf(sub: Subscription): { plan: string; billing: 'monthly' | 'annual' } | null {
  const price = sub.items.data[0]?.price;
  const m = price?.metadata;
  // A price that was replaced loses its lookup key, and people who bought it still have it.
  return parseLookup(price?.lookup_key) ?? (m?.product === PRODUCT ? parseLookup(`${PRODUCT}_${m.plan}_${m.billing}`) : null);
}
export function parseLookup(key: string | null | undefined): { plan: string; billing: 'monthly' | 'annual' } | null {
  const m = key?.match(/^([a-z]+)_([a-z]+)_(monthly|annual)$/);
  return m && m[1] === PRODUCT ? { plan: m[2], billing: m[3] as 'monthly' | 'annual' } : null;
}

export function origin(req: Request): string {
  const env = process.env.PUBLIC_URL;
  if (env) return env.replace(/\/$/, '');
  const u = new URL(req.url);
  return `${req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '')}://${req.headers.get('x-forwarded-host') ?? u.host}`;
}
