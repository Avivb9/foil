// Payments, limits and the AI budget without a real Stripe or database, for `npm run local -- pay` and the tests.
// chargeFunctions copies supabase/foil_charge.sql and the billing functions already in the database.
// stripeStandIn answers the few Stripe calls Foil makes, and shows a checkout page with no card field at all.
import { createHmac, randomBytes } from 'node:crypto';
import { Refused, type Fn, type Shelf } from './local-teams.js';

type Any = Record<string, any>;

/** The numbers kept by supabase/foil_charge.sql. */
export interface Books {
  spend: Map<string, { micros: number; calls: number }>;
  addresses: number;
}
export const newBooks = (): Books => ({ spend: new Map(), addresses: 0 });

/** What a plan is worth right now, worked out the way saas.account_json does. */
const settle = (a: Any) => {
  const open = a.status === 'trialing' && !!a.trialEndsAt && new Date(a.trialEndsAt).getTime() > Date.now();
  return Object.assign(a, { effective: a.status === 'active' || a.status === 'past_due' || open ? a.plan : 'free', trialExpired: a.status === 'trialing' && !open, hasBilling: !!a.stripeCustomerId });
};

export function chargeFunctions({ accounts, copies, runs, jobs = [], sharedWith = () => false }: Shelf & { sharedWith?: (user: string, deal: string) => boolean }, books: Books): Fn {
  return {
    saas_foil_server_tests: (a) => {
      const mine = runs.filter((r) => r.user === a.p_user);
      if (mine.some((r) => r.deal === a.p_deal)) return null;
      return new Set(mine.map((r) => r.deal).filter((d) => !sharedWith(a.p_user, d))).size;
    },
    saas_foil_test_delete: (a, me) => {
      if (sharedWith(me!, a.p_deal)) throw new Refused('This test is shared with your team. Remove it for everyone, or make it private first.');
      let n = 0;
      for (const list of [copies, runs, jobs] as Any[][])
        for (const x of list.filter((x) => x.user === me && x.deal === a.p_deal)) {
          list.splice(list.indexOf(x), 1);
          if (list === copies) n++;
        }
      return n;
    },
    saas_foil_server_spend: (a) => {
      const row = books.spend.get(a.p_month) ?? { micros: 0, calls: 0 };
      if (a.p_cap !== null) {
        if (row.micros + a.p_micros > a.p_cap) return -1;
        row.calls++;
      }
      row.micros = Math.max(0, row.micros + a.p_micros);
      books.spend.set(a.p_month, row);
      return row.micros;
    },
    saas_foil_address_entered: () => {
      books.addresses++;
      return null;
    },
    saas_server_billing: (a) => {
      const acc = accounts.get(a.p_user);
      if (!acc) return null;
      const { customerId, subscriptionId, ...rest } = a.p as Any;
      return settle(Object.assign(acc, rest, customerId === undefined ? {} : { stripeCustomerId: customerId }, subscriptionId === undefined ? {} : { stripeSubscriptionId: subscriptionId }));
    },
    saas_server_user_by_customer: (a) => [...accounts].find(([, x]) => x.stripeCustomerId === a.p_customer)?.[0] ?? null,
  };
}

/** Stripe sends nested fields as a[b][0][c]=x. */
export function unform(body: string): Any {
  const out: Any = {};
  for (const [key, v] of new URLSearchParams(body)) {
    const path = key.split(/[[\]]+/).filter(Boolean);
    let at = out;
    path.slice(0, -1).forEach((k) => (at = at[k] ??= {}));
    at[path[path.length - 1]] = v;
  }
  return out;
}

const PRICES = (['pmm', 'team'] as const).flatMap((plan) => (['monthly', 'annual'] as const).map((billing) => ({ id: `price_${plan}_${billing}`, plan, billing, lookup_key: `foil_${plan}_${billing}`, metadata: { product: 'foil', plan, billing } })));
const LABEL: Record<string, string> = { pmm: 'Solo', team: 'Team' };
const AMOUNT: Record<string, string> = { pmm_monthly: '$10 every month', pmm_annual: '$96 every year', team_monthly: '$40 every month', team_annual: '$384 every year' };
const id = (kind: string) => `${kind}_${randomBytes(6).toString('hex')}`;
const DAY = 86_400;

export interface StripeOptions {
  /** Where the checkout and portal pages live. */
  base: string;
  whsec: string;
  /** The real webhook endpoint. */
  webhook: (r: Request) => Promise<Response>;
  /** What each plan would show in a Stripe version that keeps the period on the item. */
  newer?: boolean;
}

export function stripeStandIn(o: StripeOptions) {
  const customers = new Map<string, Any>();
  const sessions = new Map<string, Any>();
  const subs = new Map<string, Any>();
  const sentBack: string[] = [];

  const event = (type: string, object: Any) => {
    const payload = JSON.stringify({ id: id('evt'), type, data: { object } });
    const t = Math.floor(Date.now() / 1000);
    const v1 = createHmac('sha256', o.whsec).update(`${t}.${payload}`).digest('hex');
    return o.webhook(new Request(`${o.base}/webhook`, { method: 'POST', headers: { 'stripe-signature': `t=${t},v1=${v1}` }, body: payload }));
  };
  const show = (s: Any) => {
    const { period, ...rest } = s;
    return o.newer ? { ...rest, items: { data: [{ ...s.items.data[0], current_period_end: period }] } } : { ...rest, current_period_end: period };
  };
  const changed = async (s: Any, type = 'customer.subscription.updated') => {
    const r = await event(type, show(s));
    sentBack.push(((await r.json()) as Any).result);
    return r;
  };
  const price = (key: string) => PRICES.find((p) => p.id === key || p.lookup_key === key);

  /** The calls Foil makes to api.stripe.com. */
  async function api(url: URL, method: string, body: string): Promise<Response> {
    const path = url.pathname.replace(/^\/v1\//, '');
    const q = unform(url.search.slice(1));
    const p = unform(body);
    const [kind, key, action] = path.split('/');
    const list = (data: unknown[]) => Response.json({ object: 'list', data });
    if (kind === 'prices') return list(PRICES.filter((x) => Object.values(q.lookup_keys ?? {}).includes(x.lookup_key) || q.lookup_keys === x.lookup_key));
    if (kind === 'customers' && method === 'POST') {
      const c = { id: id('cus'), ...p };
      customers.set(c.id, c);
      return Response.json(c);
    }
    if (kind === 'subscriptions') return key ? (subs.has(key) ? Response.json(show(subs.get(key)!)) : Response.json({ error: { message: `No such subscription: ${key}` } }, { status: 404 })) : list([...subs.values()].filter((s) => s.customer === q.customer).map(show));
    if (kind === 'checkout' && key === 'sessions') {
      if (action) return Response.json(Object.assign(sessions.get(action)!, { status: 'expired' }));
      if (method === 'GET') return list([...sessions.values()].filter((s) => s.customer === q.customer && s.status === q.status));
      const s = { id: id('cs'), status: 'open', ...p } as Any;
      sessions.set(s.id, { ...s, url: `${o.base}/checkout/${s.id}` });
      return Response.json(sessions.get(s.id));
    }
    if (kind === 'billing_portal' && key === 'configurations') return list([{ id: 'bpc_foil', active: true, metadata: { product: 'foil' } }]);
    if (kind === 'billing_portal') return Response.json({ url: `${o.base}/portal/${p.customer}?back=${encodeURIComponent(p.return_url)}` });
    return Response.json({ error: { message: `The stand-in does not know ${method} ${path}` } }, { status: 400 });
  }

  const subscribe = async (s: Any) => {
    const now = Math.floor(Date.now() / 1000);
    const at = price(s.line_items[0].price)!;
    const trial = Number(s.subscription_data?.trial_end) || null;
    const sub: Any = { id: id('sub'), customer: s.customer, status: trial ? 'trialing' : 'active', trial_end: trial, period: trial ?? now + (at.billing === 'annual' ? 365 : 30) * DAY, cancel_at_period_end: false, metadata: s.subscription_data?.metadata ?? {}, items: { data: [{ price: at }] } };
    subs.set(sub.id, sub);
    Object.assign(s, { status: 'complete', subscription: sub.id });
    await changed(sub, 'customer.subscription.created');
    await event('checkout.session.completed', { ...s, mode: 'subscription' });
    return sub;
  };

  const DO: Record<string, (s: Any) => void> = {
    cancel: (s) => (s.cancel_at_period_end = true),
    resume: (s) => (s.cancel_at_period_end = false),
    end: (s) => (s.status = 'canceled'),
    charge: (s) => Object.assign(s, { status: 'active', trial_end: null, period: Math.floor(Date.now() / 1000) + 30 * DAY }),
    fail: (s) => (s.status = 'past_due'),
    team: (s) => (s.items.data[0].price = price('foil_team_monthly')),
    solo: (s) => (s.items.data[0].price = price('foil_pmm_monthly')),
  };

  const html = (title: string, inner: string) =>
    new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>body{font:16px/1.5 system-ui;max-width:34rem;margin:3rem auto;padding:0 1rem}button{font:inherit;padding:.7rem 1.2rem;margin:.3rem .3rem .3rem 0}aside{background:#fff3c4;padding:.8rem 1rem}</style></head><body><aside><b>Practice page.</b> This stands in for Stripe on your computer. There is no card field, and no money moves.</aside><h1>${title}</h1>${inner}</body></html>`,
      { headers: { 'content-type': 'text/html' } },
    );
  const go = (to: string) => new Response(null, { status: 303, headers: { location: to } });

  /** The made-up checkout and portal pages. `path` is what comes after the base address. */
  async function page(path: string, method: string, body: string): Promise<Response> {
    const url = new URL(path, 'http://x');
    const [, kind, key] = url.pathname.split('/');
    const p = unform(body);
    if (kind === 'checkout') {
      const s = sessions.get(key);
      if (!s || s.status === 'expired') return html('This checkout has closed', '<p>A newer one was opened. Go back to Foil.</p>');
      if (s.status === 'complete') return html('This checkout is finished', '<p>Go back to Foil.</p>');
      if (method === 'POST') {
        await subscribe(s);
        return go(s.success_url.replace('{CHECKOUT_SESSION_ID}', s.id));
      }
      const at = price(s.line_items[0].price)!;
      const trial = Number(s.subscription_data?.trial_end) || 0;
      return html(
        `Foil ${LABEL[at.plan]}`,
        `<p>${AMOUNT[`${at.plan}_${at.billing}`]}, for ${s.line_items[0].quantity}.</p><p>${trial ? `Free until ${new Date(trial * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. The first charge comes after that.` : 'Charged today.'}</p><form method="post"><button>Pretend to pay</button> <a href="${s.cancel_url}">Go back without paying</a></form>`,
      );
    }
    if (kind === 'portal') {
      const s = [...subs.values()].filter((x) => x.customer === key).at(-1);
      const back = url.searchParams.get('back') ?? '/';
      if (method === 'POST' && s && Object.hasOwn(DO, p.do)) {
        DO[p.do](s);
        await changed(s, s.status === 'canceled' ? 'customer.subscription.deleted' : undefined);
        return go(back);
      }
      const buttons = { cancel: 'Cancel at the end of the period', resume: 'Keep my plan', end: 'Pretend the period ended', charge: 'Pretend the trial ended and was paid', fail: 'Pretend the card failed', team: 'Switch to Team', solo: 'Switch to Solo' };
      return html('Foil billing', `<p>${s ? `${LABEL[s.items.data[0].price.plan]}, ${s.status}.` : 'No subscription.'}</p><form method="post">${Object.entries(buttons).map(([k, v]) => `<button name="do" value="${k}">${v}</button>`).join('')}</form><p><a href="${back}">Back to Foil</a></p>`);
    }
    return new Response('Not found', { status: 404 });
  }

  return { api, page, event, changed, subscribe, customers, sessions, subs, DO, results: sentBack };
}
