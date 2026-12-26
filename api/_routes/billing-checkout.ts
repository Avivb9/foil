// POST /api/billing/checkout {plan, billing, seats?} → { url } of a Stripe Checkout page.
// If the caller is still inside their free trial, the subscription keeps the same
// trial end, so choosing a plan early never cuts the trial short.
import { PAID_PLANS, caller, fail, getAccount, json, lookupKey, origin, setBilling, stripe } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const user = await caller(req);
    if (!user) return fail('Sign in first.', 401);
    const account = await getAccount(user.id);
    if (!account) return fail('Finish setting up your account first.', 403);
    const body = (await req.json().catch(() => ({}))) as { plan?: string; billing?: string; seats?: number };
    const plan = String(body.plan ?? '');
    const billing = body.billing === 'annual' ? 'annual' : 'monthly';
    if (!PAID_PLANS.includes(plan)) return fail('Unknown plan.');
    if (account.stripeSubscriptionId && ['active', 'past_due', 'trialing'].includes(account.status)) {
      return fail('You already have a subscription. Manage it from billing.', 409);
    }

    const prices = await stripe<{ data: { id: string }[] }>('prices', { 'lookup_keys[]': lookupKey(plan, billing), active: 'true', limit: 1 }, 'GET');
    const price = prices.data[0]?.id;
    if (!price) return fail('This plan is not on sale yet. Run the Stripe setup script.', 503);

    let customer = account.stripeCustomerId;
    if (!customer) {
      const c = await stripe<{ id: string }>('customers', { email: user.email ?? account.email ?? undefined, name: account.name, metadata: { user_id: user.id, product: 'foil' } });
      customer = c.id;
      await setBilling(user.id, { customerId: customer });
    }

    const trialEnd = account.status === 'trialing' && account.trialEndsAt ? Math.floor(new Date(account.trialEndsAt).getTime() / 1000) : 0;
    // Stripe needs a trial end at least 48 hours away; closer than that, billing starts now.
    const keepTrial = trialEnd > Date.now() / 1000 + 49 * 3600;
    const seats = Math.max(1, Math.min(500, Math.floor(Number(body.seats ?? 1)) || 1));
    const base = origin(req);
    const meta = { user_id: user.id, product: 'foil', plan };

    const session = await stripe<{ url: string }>('checkout/sessions', {
      mode: 'subscription',
      customer,
      client_reference_id: user.id,
      line_items: [{ price, quantity: seats, ...(false ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: 500 } } : {}) }],
      allow_promotion_codes: true,
      billing_address_collection: 'auto',
      metadata: meta,
      subscription_data: { metadata: meta, ...(keepTrial ? { trial_end: trialEnd } : {}) },
      success_url: `${base}/billing/done?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/pricing?canceled=1`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error(e);
    return fail(e instanceof Error ? e.message : 'Checkout failed', 500);
  }
}
