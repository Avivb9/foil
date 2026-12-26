import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../api/billing/[action]';
import { chargeFunctions, newBooks, stripeStandIn } from '../scripts/local-charge';
import { keepsTrial, onTrial } from '../api/_lib/plans';

const ME = '11111111-aaaa-4bbb-8ccc-000000000001';
const BASE = 'https://foil.test';
const day = 86_400_000;

let accounts: Map<string, Record<string, any>>;
let stripe: ReturnType<typeof stripeStandIn>;
let asked: { path: string; body: string }[];
let broken: string | null;

const account = (x: Record<string, unknown> = {}) => ({ plan: 'pmm', effective: 'pmm', status: 'trialing', billing: 'monthly', name: 'Ana', email: 'ana@example.com', trialEndsAt: new Date(Date.now() + 10 * day).toISOString(), currentPeriodEnd: null, trialExpired: false, hasBilling: false, ...x });
const me = () => accounts.get(ME)!;
const buy = (body: Record<string, unknown> = { plan: 'pmm', billing: 'monthly' }, auth = 'Bearer x') => POST(new Request(`${BASE}/api/billing/checkout`, { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) }));
const portal = () => POST(new Request(`${BASE}/api/billing/portal`, { method: 'POST', headers: { authorization: 'Bearer x' }, body: '{}' }));
const session = () => [...stripe.sessions.values()].at(-1)!;
/** Opens the practice checkout and pays. */
const pay = async () => stripe.page(`/checkout/${session().id}`, 'POST', '');

beforeEach(() => {
  accounts = new Map([[ME, account()]]);
  asked = [];
  broken = null;
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk');
  vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec');
  vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
  vi.stubEnv('PUBLIC_URL', BASE);
  vi.stubEnv('FOIL_TEAMS', '');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  stripe = stripeStandIn({ base: `${BASE}/pay`, whsec: 'whsec', webhook: (r) => POST(new Request(`${BASE}/api/billing/webhook`, r)) });
  const fn = { ...chargeFunctions({ users: new Map(), accounts, used: new Map(), copies: [], runs: [] }, newBooks()), saas_server_account: (a: any) => (accounts.has(a.p_user) ? { ...accounts.get(a.p_user), userId: a.p_user } : null) } as Record<string, (a: any, m: string | null) => unknown>;
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (broken && url.href.includes(broken)) return Response.json({ error: { message: 'secret detail sk_live_123' } }, { status: 500 });
    if (url.hostname === 'api.stripe.com') {
      asked.push({ path: `${init?.method ?? 'GET'} ${url.pathname.slice(4)}`, body: String(init?.body ?? '') });
      return stripe.api(url, init?.method ?? 'GET', String(init?.body ?? ''));
    }
    if (url.pathname.endsWith('/auth/v1/user')) return new Headers(init?.headers).get('authorization') === 'Bearer x' ? Response.json({ id: ME, email: 'ana@example.com' }) : Response.json({}, { status: 401 });
    const name = url.pathname.split('/').pop()!;
    if (!fn[name]) return Response.json({ message: `${name} missing` }, { status: 404 });
    return Response.json(fn[name](JSON.parse(String(init?.body ?? '{}')), ME) ?? null);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('buying a plan', () => {
  it('goes from a free trial to a paid plan, and keeps the days that were left', async () => {
    const r = await buy({ plan: 'pmm', billing: 'annual' });
    expect(((await r.json()) as any).url).toContain('/pay/checkout/');
    // Leaving the checkout changes nothing about the plan.
    expect(me()).toMatchObject({ status: 'trialing', currentPeriodEnd: null });
    expect(onTrial(me() as any)).toBe(true);
    await pay();
    expect(me()).toMatchObject({ plan: 'pmm', billing: 'annual', status: 'trialing', effective: 'pmm', cancelAtPeriodEnd: false });
    expect(new Date(me().currentPeriodEnd).getTime()).toBeGreaterThan(Date.now() + 9 * day);
    expect(onTrial(me() as any)).toBe(false);
  });

  it('charges at once when the trial is over or almost over', async () => {
    for (const trialEndsAt of [new Date(Date.now() - day), new Date(Date.now() + day)]) {
      accounts.set(ME, account({ trialEndsAt: trialEndsAt.toISOString() }));
      await buy();
      expect(session().subscription_data.trial_end).toBeUndefined();
    }
    await pay();
    expect(me()).toMatchObject({ status: 'active', effective: 'pmm' });
  });

  it('tells people the same thing the checkout does about the first charge', async () => {
    for (const days of [1, 2, 3, 9]) {
      const trial = { trialEndsAt: new Date(Date.now() + days * day).toISOString() };
      accounts.set(ME, account(trial));
      await buy();
      expect(!!session().subscription_data.trial_end).toBe(days > 2);
      expect(keepsTrial({ status: 'trialing', ...trial })).toBe(days > 2);
    }
    expect(keepsTrial({ status: 'active', trialEndsAt: new Date(Date.now() + 9 * day).toISOString() })).toBe(false);
  });

  it('sells one plan for one price, never by the seat', async () => {
    await buy({ plan: 'pmm', billing: 'monthly', seats: 7 });
    expect(session().line_items).toEqual({ 0: { price: 'price_pmm_monthly', quantity: '1' } });
  });

  it('sells Team only once teams are on', async () => {
    expect((await buy({ plan: 'team' })).status).toBe(409);
    vi.stubEnv('FOIL_TEAMS', 'on');
    expect((await buy({ plan: 'team' })).status).toBe(200);
  });

  it('refuses plans that do not exist, and people who are not signed in', async () => {
    expect((await buy({ plan: 'free' })).status).toBe(400);
    expect((await buy({ plan: '__proto__' })).status).toBe(400);
    expect((await buy(undefined, 'Bearer nobody')).status).toBe(401);
  });

  it('never sells a second subscription, even before the first one has arrived', async () => {
    await buy();
    const first = session();
    // The payment went through, and Foil has not heard of it yet.
    broken = '/rpc/saas_server_billing';
    await pay();
    broken = null;
    expect(me().stripeSubscriptionId).toBeUndefined();
    const r = await buy();
    expect(r.status).toBe(409);
    expect(((await r.json()) as any).error).toContain('already have a subscription');
    expect(first.status).toBe('complete');
  });

  it('closes a checkout left open in another tab', async () => {
    await buy();
    const old = session();
    await buy({ plan: 'pmm', billing: 'annual' });
    expect(old.id).not.toBe(session().id);
    expect(stripe.sessions.get(old.id)!.status).toBe('expired');
    expect(session().status).toBe('open');
  });

  it('says so in plain words when payments are not set up, and never shows an inner error', async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', '');
    const off = await buy();
    expect(off.status).toBe(503);
    expect(((await off.json()) as any).error).toContain('cannot take payments yet');
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk');
    broken = 'api.stripe.com';
    for (const r of [await buy(), await (accounts.set(ME, account({ stripeCustomerId: 'cus_1' })), portal())]) {
      expect(r.status).toBe(502);
      expect(JSON.stringify(await r.json())).not.toContain('sk_live');
    }
  });

  it('comes back to where it was opened', async () => {
    await buy({ plan: 'pmm', from: 'settings' });
    expect(session().cancel_url).toBe(`${BASE}/settings/billing?canceled=1`);
    await buy({ plan: 'pmm', from: 'https://evil.example' });
    expect(session().cancel_url).toBe(`${BASE}/pricing?canceled=1`);
  });
});

describe('what Stripe says later', () => {
  const start = async () => {
    await buy();
    await pay();
    return [...stripe.subs.values()].at(-1)!;
  };

  it('follows a failed card, a cancellation and the end of a plan', async () => {
    const s = await start();
    s.status = 'past_due';
    await stripe.changed(s);
    expect(me()).toMatchObject({ status: 'past_due', effective: 'pmm' });
    Object.assign(s, { status: 'active', cancel_at_period_end: true });
    await stripe.changed(s);
    expect(me()).toMatchObject({ status: 'active', cancelAtPeriodEnd: true, effective: 'pmm' });
    s.status = 'canceled';
    await stripe.changed(s, 'customer.subscription.deleted');
    expect(me()).toMatchObject({ status: 'canceled', effective: 'free' });
  });

  it('ends the plan when Stripe gives up on the card', async () => {
    const s = await start();
    s.status = 'unpaid';
    await stripe.changed(s);
    expect(me()).toMatchObject({ status: 'canceled', effective: 'free' });
  });

  it('reads what is true now, so an old event cannot undo a newer one', async () => {
    const s = await start();
    const old = { ...s, status: 'past_due' };
    s.status = 'active';
    await stripe.event('customer.subscription.updated', old);
    expect(me().status).toBe('active');
  });

  it('keeps a new plan when an older subscription ends', async () => {
    const first = await start();
    first.status = 'canceled';
    await stripe.changed(first);
    await buy();
    await pay();
    expect(me().stripeSubscriptionId).not.toBe(first.id);
    await stripe.changed(first, 'customer.subscription.deleted');
    expect(stripe.results.at(-1)).toBe('an older subscription');
    // The free trial was used the first time, so this one is paid from the start.
    expect(me()).toMatchObject({ status: 'active', effective: 'pmm' });
  });

  it('knows the plan by its price, also when a replaced price has lost its name', async () => {
    const s = await start();
    stripe.DO.team(s);
    await stripe.changed(s);
    expect(me().plan).toBe('team');
    s.items = { data: [{ price: { lookup_key: null, metadata: { product: 'foil', plan: 'pmm', billing: 'annual' } } }] };
    await stripe.changed(s);
    expect(me()).toMatchObject({ plan: 'pmm', billing: 'annual' });
  });

  it('reads the end of the period from newer Stripe versions too', async () => {
    stripe = stripeStandIn({ base: `${BASE}/pay`, whsec: 'whsec', newer: true, webhook: (r) => POST(new Request(`${BASE}/api/billing/webhook`, r)) });
    await start();
    expect(new Date(me().currentPeriodEnd).getTime()).toBeGreaterThan(Date.now());
  });

  it('leaves other products and unfinished payments alone', async () => {
    const s = await start();
    const before = { ...me() };
    Object.assign(s, { status: 'incomplete' });
    await stripe.changed(s);
    expect(stripe.results.at(-1)).toBe('not paid yet');
    Object.assign(s, { status: 'canceled', metadata: { product: 'tierly', user_id: ME }, items: { data: [{ price: { lookup_key: 'tierly_pro_monthly' } }] } });
    await stripe.changed(s);
    expect(stripe.results.at(-1)).toBe('another product');
    expect(me()).toEqual(before);
  });

  it('refuses a call that Stripe did not sign, and asks for a repeat when saving failed', async () => {
    const forged = await POST(new Request(`${BASE}/api/billing/webhook`, { method: 'POST', headers: { 'stripe-signature': 't=1,v1=abc' }, body: '{}' }));
    expect(forged.status).toBe(400);
    const s = await start();
    broken = '/rpc/saas_server_billing';
    const r = await stripe.event('customer.subscription.updated', s);
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain('sk_live');
  });

  it('opens the billing portal only for someone with something to manage', async () => {
    expect((await portal()).status).toBe(404);
    await start();
    expect(((await (await portal()).json()) as any).url).toContain('/pay/portal/cus_');
  });
});
