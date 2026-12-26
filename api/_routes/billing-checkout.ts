// POST /api/billing/checkout {plan, billing, from?} → { url } of a Stripe Checkout page.
// If the caller is still inside their free trial, the subscription keeps the same
// trial end. In its last two days Stripe cannot do that, and the first charge is today.
import { keepsTrial } from '../_lib/plans.js';
import { BILLING_DOWN, PAID_PLANS, PRODUCT, canCharge, caller, fail, getAccount, json, lookupKey, origin, planOf, setBilling, stripe, teamsOn, type Subscription } from '../_saas.js';

const HAVE_ONE = 'You already have a subscription. Change it under Settings, Billing.';
/** A subscription that is paid for, waiting for its first payment, or being tried again. */
const OPEN = ['trialing', 'active', 'past_due', 'unpaid', 'paused'];

export async function POST(req: Request): Promise<Response> {
  try {
    const user = await caller(req);
    if (!user) return fail('Sign in first.', 401);
    const account = await getAccount(user.id);
    if (!account) return fail('Finish setting up your account first.', 403);
    const body = (await req.json().catch(() => ({}))) as { plan?: string; billing?: string; from?: string };
    const plan = String(body.plan ?? '');
    const billing = body.billing === 'annual' ? 'annual' : 'monthly';
    if (!PAID_PLANS.includes(plan)) return fail('Unknown plan.');
    if (plan === 'team' && !teamsOn()) return fail('Team is not on sale yet. Solo is.', 409);
    if (account.stripeSubscriptionId && ['active', 'past_due', 'trialing'].includes(account.status)) return fail(HAVE_ONE, 409);

    const price = canCharge() ? (await stripe<{ data: { id: string }[] }>('prices', { 'lookup_keys[]': lookupKey(plan, billing), active: 'true', limit: 1 }, 'GET')).data[0]?.id : null;
    if (!price) {
      console.error(`No price for ${lookupKey(plan, billing)}. See “Stripe” in LAUNCH.md.`);
      return fail('Foil cannot take payments yet, and nothing was charged. Email hello@avivbraun.com and we will write when it can.', 503);
    }

    let customer = account.stripeCustomerId;
    if (customer) {
      // Stripe may know about a payment that has not reached the account yet, so ask before selling a second one.
      const [subs, open] = await Promise.all([
        stripe<{ data: Subscription[] }>('subscriptions', { customer, status: 'all', limit: 20 }, 'GET'),
        stripe<{ data: { id: string; metadata?: Record<string, string> }[] }>('checkout/sessions', { customer, status: 'open', limit: 20 }, 'GET'),
      ]);
      if (subs.data.some((s) => OPEN.includes(s.status) && planOf(s))) return fail(HAVE_ONE, 409);
      // A checkout left open in another tab could be paid as well. Only the newest one stays open.
      await Promise.all(open.data.filter((s) => s.metadata?.product === PRODUCT).map((s) => stripe(`checkout/sessions/${s.id}/expire`, {}, 'POST')));
    } else {
      const c = await stripe<{ id: string }>('customers', { email: user.email ?? account.email ?? undefined, name: account.name || undefined, metadata: { user_id: user.id, product: PRODUCT } });
      customer = c.id;
      await setBilling(user.id, { customerId: customer });
    }

    const base = origin(req);
    const meta = { user_id: user.id, product: PRODUCT, plan };

    const session = await stripe<{ url: string }>('checkout/sessions', {
      mode: 'subscription',
      customer,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      metadata: meta,
      subscription_data: { metadata: meta, ...(keepsTrial(account) ? { trial_end: Math.floor(new Date(account.trialEndsAt!).getTime() / 1000) } : {}) },
      success_url: `${base}/billing/done?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}${body.from === 'settings' ? '/settings/billing' : '/pricing'}?canceled=1`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error(e);
    return fail(BILLING_DOWN, 502);
  }
}
