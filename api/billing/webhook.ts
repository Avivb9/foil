// POST /api/billing/webhook — Stripe events keep the account's plan and status in step.
import { fail, json, parseLookup, setBilling, stripe, userByCustomer, verifyStripe } from '../_saas.js';

type Sub = {
  id: string;
  customer: string;
  status: string;
  trial_end: number | null;
  current_period_end: number;
  cancel_at_period_end: boolean;
  metadata?: Record<string, string>;
  items: { data: { price: { lookup_key: string | null } }[] };
};

const STATUS: Record<string, string> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  unpaid: 'past_due',
  incomplete: 'past_due',
  canceled: 'canceled',
  incomplete_expired: 'canceled',
  paused: 'canceled',
};

async function applySubscription(sub: Sub) {
  const userId = sub.metadata?.user_id || (await userByCustomer(sub.customer));
  if (!userId) return;
  const parsed = parseLookup(sub.items.data[0]?.price.lookup_key);
  const iso = (s: number | null) => (s ? new Date(s * 1000).toISOString() : null);
  await setBilling(userId, {
    customerId: sub.customer,
    subscriptionId: sub.id,
    status: STATUS[sub.status] ?? 'past_due',
    ...(parsed ? { plan: parsed.plan, billing: parsed.billing } : {}),
    ...(sub.trial_end ? { trialEndsAt: iso(sub.trial_end) } : {}),
    currentPeriodEnd: iso(sub.current_period_end),
    cancelAtPeriodEnd: sub.cancel_at_period_end,
  });
}

export async function POST(req: Request): Promise<Response> {
  const whsec = process.env.STRIPE_WEBHOOK_SECRET;
  if (!whsec) return fail('STRIPE_WEBHOOK_SECRET is not set', 500);
  const payload = await req.text();
  if (!verifyStripe(payload, req.headers.get('stripe-signature'), whsec)) return fail('bad signature', 400);
  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, any> } };
  try {
    const o = event.data.object;
    if (event.type === 'checkout.session.completed' && o.mode === 'subscription' && o.subscription) {
      await applySubscription(await stripe<Sub>(`subscriptions/${o.subscription}`));
    } else if (event.type.startsWith('customer.subscription.')) {
      await applySubscription(o as Sub);
    }
    return json({ received: true });
  } catch (e) {
    console.error(e);
    // A 500 makes Stripe retry later.
    return fail(e instanceof Error ? e.message : 'webhook failed', 500);
  }
}
