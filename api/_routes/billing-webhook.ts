// POST /api/billing/webhook — Stripe events keep the account's plan and status in step.
// An event only says that something changed. What is true now is read from Stripe, so events
// that arrive late, twice or in the wrong order end in the same place.
import { PRODUCT, fail, getAccount, json, planOf, setBilling, stripe, userByCustomer, verifyStripe, type Subscription } from '../_saas.js';

const STATUS: Record<string, string> = {
  trialing: 'trialing',
  active: 'active',
  // Stripe is still trying the card, so the plan stays on.
  past_due: 'past_due',
  // Stripe gave up, or it was paused or ended.
  unpaid: 'canceled',
  paused: 'canceled',
  canceled: 'canceled',
  incomplete_expired: 'canceled',
  // 'incomplete' is left out: the first payment has not gone through, so nothing changes yet.
};
const iso = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

async function applySubscription(id: string): Promise<string> {
  const sub = await stripe<Subscription>(`subscriptions/${id}`);
  const bought = planOf(sub);
  if (!bought && sub.metadata?.product !== PRODUCT) return 'another product';
  const status = STATUS[sub.status];
  if (!status) return 'not paid yet';
  const userId = (sub.metadata?.product === PRODUCT ? sub.metadata.user_id : null) || (await userByCustomer(sub.customer));
  const account = userId ? await getAccount(userId) : null;
  if (!userId || !account) return 'no account';
  // Someone who left and came back has two. The end of the old one must not end the new one.
  if (status === 'canceled' && account.stripeSubscriptionId && account.stripeSubscriptionId !== sub.id) return 'an older subscription';
  await setBilling(userId, {
    customerId: sub.customer,
    subscriptionId: sub.id,
    status,
    ...(bought ?? {}),
    ...(sub.trial_end ? { trialEndsAt: iso(sub.trial_end) } : {}),
    currentPeriodEnd: iso(sub.current_period_end ?? sub.items.data[0]?.current_period_end),
    cancelAtPeriodEnd: sub.cancel_at_period_end,
  });
  return 'saved';
}

export async function POST(req: Request): Promise<Response> {
  const whsec = process.env.STRIPE_WEBHOOK_SECRET;
  if (!whsec) return fail('STRIPE_WEBHOOK_SECRET is not set', 500);
  const payload = await req.text();
  if (!verifyStripe(payload, req.headers.get('stripe-signature'), whsec)) return fail('bad signature', 400);
  try {
    const event = JSON.parse(payload) as { type: string; data: { object: { id: string; mode?: string; subscription?: string | { id: string } | null } } };
    const o = event.data.object;
    const id = event.type.startsWith('customer.subscription.') ? o.id : event.type === 'checkout.session.completed' && o.mode === 'subscription' ? (typeof o.subscription === 'string' ? o.subscription : o.subscription?.id) : null;
    return json({ received: true, result: id ? await applySubscription(id) : 'nothing to do' });
  } catch (e) {
    console.error(e);
    // A 500 makes Stripe send it again later.
    return fail('The event could not be saved.', 500);
  }
}
