// Server helpers shared by this product's /api routes: who is calling, their
// account, usage limits, and a dependency-free Stripe client.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const PRODUCT = 'foil';
export const TRIAL_DAYS = 14;
/** Paid plans and their monthly allowance of metered units (runs, PRs, …). */
export const PAID_PLANS: Record<string, { units: number }> = { pmm: { units: 200 }, team: { units: 1000 } };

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

/** Signed-in caller on an active paid plan or trial, or an error Response. */
export async function requirePaid(req: Request): Promise<{ user: { id: string; email: string | null; token: string }; account: ServerAccount; limit: number } | Response> {
  const user = await caller(req);
  if (!user) return fail('Sign in first.', 401);
  const account = await getAccount(user.id);
  if (!account) return fail('Finish setting up your account first.', 403);
  const plan = PAID_PLANS[account.effective];
  if (!plan) {
    return fail(account.trialExpired ? 'Your trial has ended. Choose a plan to keep going.' : 'This needs a paid plan or an active trial.', 402);
  }
  return { user, account, limit: plan.units };
}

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
