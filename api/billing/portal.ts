// POST /api/billing/portal → { url } of the Stripe customer portal (change plan, card, invoices, cancel).
import { PRODUCT, caller, fail, getAccount, json, origin, stripe } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    const user = await caller(req);
    if (!user) return fail('Sign in first.', 401);
    const account = await getAccount(user.id);
    if (!account?.stripeCustomerId) return fail('No billing yet. Choose a plan first.', 404);
    // One Stripe account can sell several products; use the portal set up for this one by scripts/stripe-setup.mjs.
    const configs = await stripe<{ data: { id: string; active: boolean; metadata?: Record<string, string> }[] }>('billing_portal/configurations', { limit: 100 }, 'GET');
    const configuration = configs.data.find((c) => c.active && c.metadata?.product === PRODUCT)?.id;
    const s = await stripe<{ url: string }>('billing_portal/sessions', { customer: account.stripeCustomerId, configuration, return_url: `${origin(req)}/settings/billing` });
    return json({ url: s.url });
  } catch (e) {
    console.error(e);
    return fail(e instanceof Error ? e.message : 'Billing portal failed', 500);
  }
}
