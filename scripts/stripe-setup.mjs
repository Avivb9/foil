#!/usr/bin/env node
// Creates (or updates) this product's Stripe catalogue, customer portal and webhook.
// Safe to run again. Use a test key first, then your live key.
//
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-setup.mjs https://your-domain.com
//   Add --team once teams are switched on (“Teams” in LAUNCH.md). Until then Team is not sold.
//
// Prints the STRIPE_WEBHOOK_SECRET to add to the hosting environment.

const PRODUCT = 'foil';
const LABEL = 'Foil';
const TEAM = process.argv.includes('--team');
/** plan id → display name and monthly USD price, from src/data/pricing.ts. */
const PLANS = { pmm: { name: 'Solo', monthly: 10 }, ...(TEAM ? { team: { name: 'Team', monthly: 40 } } : {}) };
const STRIPE_VERSION = '2024-06-20'; // the version api/_saas.ts reads
const ANNUAL_MONTHS_PAID = 9.6; // 20% off yearly
const EVENTS = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'];

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('Set STRIPE_SECRET_KEY first.');
  process.exit(1);
}
const site = process.argv.slice(2).find((a) => /^https?:/.test(a))?.replace(/\/$/, '');

function form(obj, prefix = '', out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const kk = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'object' ? form(x, `${kk}[${i}]`, out) : out.append(`${kk}[${i}]`, String(x))));
    else if (typeof v === 'object') form(v, kk, out);
    else out.append(kk, String(v));
  }
  return out;
}
async function api(path, params, method = params ? 'POST' : 'GET') {
  const qs = method === 'GET' && params ? `?${form(params)}` : '';
  const res = await fetch(`https://api.stripe.com/v1/${path}${qs}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': STRIPE_VERSION },
    body: method === 'POST' && params ? form(params) : undefined,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`${path}: ${body.error?.message ?? res.status}`);
  return body;
}

const portalProducts = [];
for (const [plan, { name, monthly }] of Object.entries(PLANS)) {
  const productId = `${PRODUCT}_${plan}`;
  let product;
  try {
    product = await api(`products/${productId}`);
    if (product.name !== `${LABEL} ${name}`) await api(`products/${productId}`, { name: `${LABEL} ${name}` });
  } catch (e) {
    if (!/No such product/.test(e.message)) throw e;
    product = await api('products', { id: productId, name: `${LABEL} ${name}`, metadata: { product: PRODUCT, plan } });
    console.log(`created product ${product.id}`);
  }
  const prices = [];
  for (const [billing, amount, interval] of [
    ['monthly', monthly, 'month'],
    ['annual', Math.round(monthly * ANNUAL_MONTHS_PAID), 'year'],
  ]) {
    const lookup = `${PRODUCT}_${plan}_${billing}`;
    const found = (await api('prices', { 'lookup_keys[]': lookup, active: 'true' }, 'GET')).data[0];
    if (found && found.unit_amount === amount * 100 && found.recurring?.interval === interval) {
      prices.push(found.id);
      console.log(`ok      ${lookup} = $${amount}/${interval}`);
      continue;
    }
    const price = await api('prices', {
      product: product.id,
      currency: 'usd',
      unit_amount: amount * 100,
      recurring: { interval },
      lookup_key: lookup,
      transfer_lookup_key: 'true',
      tax_behavior: 'exclusive',
      nickname: `${LABEL} ${name}, ${billing}`,
      metadata: { product: PRODUCT, plan, billing },
    });
    if (found) await api(`prices/${found.id}`, { active: 'false' });
    prices.push(price.id);
    console.log(`created ${lookup} = $${amount}/${interval}`);
  }
  portalProducts.push({ product: product.id, prices });
}

const portal = {
  business_profile: { headline: `Manage your ${LABEL} subscription` },
  features: {
    invoice_history: { enabled: 'true' },
    payment_method_update: { enabled: 'true' },
    customer_update: { enabled: 'true', allowed_updates: ['email', 'address', 'tax_id'] },
    subscription_cancel: { enabled: 'true', mode: 'at_period_end' },
    subscription_update: { enabled: 'true', default_allowed_updates: ['price'], proration_behavior: 'create_prorations', products: portalProducts },
  },
  metadata: { product: PRODUCT },
};
const configs = (await api('billing_portal/configurations', { limit: 100 }, 'GET')).data.filter((c) => c.metadata?.product === PRODUCT);
if (configs[0]) await api(`billing_portal/configurations/${configs[0].id}`, { ...portal, default_return_url: undefined });
else await api('billing_portal/configurations', portal);
console.log('ok      customer portal');

if (site) {
  const url = `${site}/api/billing/webhook`;
  const hooks = (await api('webhook_endpoints', { limit: 100 }, 'GET')).data;
  const existing = hooks.find((h) => h.url === url);
  if (existing) {
    await api(`webhook_endpoints/${existing.id}`, { enabled_events: EVENTS });
    console.log(`ok      webhook ${url} (secret unchanged; find it in the dashboard)`);
  } else {
    const hook = await api('webhook_endpoints', { url, enabled_events: EVENTS, description: `${LABEL} billing`, api_version: STRIPE_VERSION });
    console.log(`created webhook ${url}`);
    console.log(`\nSTRIPE_WEBHOOK_SECRET=${hook.secret}\n`);
  }
} else {
  console.log('Pass your site URL to also create the webhook, e.g. node scripts/stripe-setup.mjs https://example.com');
}
