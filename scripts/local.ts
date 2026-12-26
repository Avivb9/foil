// The whole app on your computer, signed in, with no keys and no cost: `npm run local`.
// The pages and the /api endpoints are the real ones. Accounts, the database, the AI buyers
// and email are stand-ins kept in memory, so nothing here says anything about a real model.
// Pages on acme.example and bolt.example are made up. Any other address is really read.
//   npm run local -- jobs    tests carry on when the page is closed, as with supabase/foil_jobs.sql
//   npm run local -- team    shared workspaces, as with supabase/foil_teams.sql. Open http://visitor.localhost:5194
//                            in another tab for a second person. Invites are printed here instead of emailed.
//   npm run local -- pay     test limits, real deletes and payments, as with supabase/foil_charge.sql and Stripe.
//                            The checkout is a practice page: no card field, no money. Add budget=0.05 at the end
//                            to see what customers read when the monthly AI limit is reached.
//   PORT=5194, DELAY=300     the port, and how many milliseconds each buyer takes
import dns from 'node:dns/promises';
import { createServer as createHttp, type IncomingMessage } from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { randomUUID } from 'node:crypto';
import { chargeFunctions, newBooks, stripeStandIn } from './local-charge.js';
import { Refused, teamFunctions, type Fn } from './local-teams.js';

const PORT = Number(process.env.PORT || 5194);
const DELAY = Number(process.env.DELAY || 300);
const JOBS = process.argv.includes('jobs');
const TEAM = process.argv.includes('team');
const PAY = process.argv.includes('pay');
const ORIGIN = `http://localhost:${PORT}`;
const DB = `${ORIGIN}/standin`;

// Set before anything from the app is loaded, so no real service is ever called.
Object.assign(process.env, { SUPABASE_URL: DB, VITE_SUPABASE_URL: DB, SAAS_SERVER_SECRET: 'local-only-'.repeat(4), GEMINI_API_KEY: 'standin', PUBLIC_URL: ORIGIN });
for (const k of ['GROQ_API_KEY', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'RESEND_API_KEY', 'MAIL_FROM', 'FOIL_SUPABASE_URL']) delete process.env[k];
if (JOBS || TEAM) Object.assign(process.env, { RESEND_API_KEY: 'standin', MAIL_FROM: 'Foil <local@example.com>' });
if (JOBS) process.env.VITE_BACKGROUND_TESTS = 'on';
if (TEAM) Object.assign(process.env, { FOIL_TEAMS: 'on', VITE_TEAMS: 'on' });
if (PAY) Object.assign(process.env, { VITE_CHARGE: 'on', STRIPE_SECRET_KEY: 'standin', STRIPE_WEBHOOK_SECRET: 'whsec_standin' });
// The monthly limit on AI spending needs the database part, so it is part of this mode.
process.env.FOIL_AI_BUDGET_USD = (PAY && process.argv.find((a) => a.startsWith('budget='))?.slice(7)) || '';

// ── Made-up pages ──
const page = (name: string, lines: string[]) => `<!doctype html><html><head><title>${name}</title></head><body><main>${lines.map((l, i) => (i ? `<p>${l}</p>` : `<h1>${l}</h1>`)).join('')}</main></body></html>`;
const PAGES: Record<string, string> = {
  'acme.example': page('Acme Analytics', [
    'Product analytics your whole team can read',
    'Acme shows what people do in your product, without a data team. Most teams see their first chart within minutes of installing.',
    'We host customer data in several regions around the world and review our security every year.',
    'Every plan includes single sign-on, roles and permissions, and an export of everything you collect.',
    'Plans start at $49 a month for five seats. You can add seats at any time from the billing page.',
    'Install with one line of code, or send events from your own servers with our SDKs for web, iOS and Android.',
    'Templates for funnels, retention and onboarding help your team answer the first question on day one.',
  ]),
  'bolt.example': page('Bolt Metrics', [
    'Metrics for teams that ship every day',
    'Bolt keeps all customer data in the EU, in Frankfurt and Dublin, and never moves it out.',
    'One flat price of $300 a month covers every seat and every event, so the bill never surprises you.',
    'Bolt connects to your warehouse and reads the tables you already have, with no extra tracking code.',
    'New teams are live within a week, with a named person to help them.',
  ]),
};

// ── Stand-in buyers: they look for the words of a need on the page, and are a little moody ──
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SMALL = new Set('the and our for with must that this from your they need want have are can not all any its into over how what when who will'.split(' '));
const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{2,}/g)?.filter((w) => !SMALL.has(w)).map((w) => w.slice(0, 5)) ?? []);
function best(need: string, lines: string[]) {
  const want = words(need);
  return lines
    // A line that only asks the question answers nothing.
    .map((line) => ({ line, score: /^Buyers often ask us/.test(line) ? 0 : [...words(line)].filter((w) => want.has(w)).length / (want.size || 1) }))
    .sort((a, b) => b.score - a.score)[0];
}
function buyer(system: string, user: string) {
  const [, asked = '', excerpts = ''] = /REQUIREMENTS\n([\s\S]*?)\n\nEXCERPTS[^\n]*\n([\s\S]*)/.exec(user) ?? [];
  const mine = /own requirement\(s\) ([^:]*):/.exec(system)?.[1].split(', ') ?? [];
  const needs = [...asked.matchAll(/^(\S+) \[\w+\] (.*)$/gm)].map((m) => ({ id: m[1], text: m[2] }));
  const vendors = excerpts.split(/=== VENDOR: /).slice(1).map((part) => {
    const [name, rest] = [part.slice(0, part.indexOf(' ===')), part.slice(part.indexOf('\n') + 1)];
    const url = /^\[(\S+)\]$/m.exec(rest)?.[1] ?? null;
    const lines = rest.split('\n').filter((l) => l.length > 24 && !/^\[/.test(l));
    // A buyer the customer changed is harder to please, so the change is visible here too.
    const bar = /^What makes you say no: /m.test(system) ? 0.95 : 0.5;
    const requirements = needs.map((n) => {
      const hit = best(n.text, lines);
      const sure = (hit?.score ?? 0) + (Math.random() - 0.5) * 0.3;
      const quote = hit && hit.score > 0.15 ? hit.line : null;
      return { id: n.id, status: sure > (mine.includes(n.id) ? bar : 0.5) ? 'met' : 'unclear', quote: quote?.split(' ').slice(0, 40).join(' ') ?? null, url: quote ? url : null, note: '' };
    });
    const missed = requirements.filter((r) => r.status !== 'met' && mine.includes(r.id)).length;
    return { vendor: name, requirements, fitScore: Math.max(1, 8 - missed * 3), topConcern: '' };
  });
  const first = [...vendors].sort((a, b) => b.fitScore - a.fitScore)[0];
  return { vendors, preferred: first && first.fitScore >= 5 ? first.vendor : 'no_decision', reason: 'Stand-in buyer.', confidence: 0.6 };
}
function model(system: string, user: string): unknown {
  if (/^You read a positioning statement/.test(system)) {
    const said = /<<<\n([\s\S]*?)\n>>>/.exec(user)?.[1] ?? '';
    const wants = /^What you care about: (.*)$/m.exec(system)?.[1] ?? '';
    const hit = best(`${wants} ${/^You always ask for: (.*)$/m.exec(system)?.[1] ?? ''}`, said.split(/(?<=\.)\s/));
    const stop = (hit?.score ?? 0) + (Math.random() - 0.5) * 0.1 < 0.12;
    return { verdict: stop ? 'stop' : 'read_on', quote: hit?.score ? hit.line : null, says: stop ? 'Nothing here is about what I care about.' : 'This is close enough to keep reading.', fix: `Say something about this: ${wants.split(',')[0].toLowerCase()}.` };
  }
  if (/buying committee\.\n/.test(system)) return buyer(system, user);
  if (/^You are a product marketer/.test(system)) {
    const need = /^Need: (.*)$/m.exec(user)?.[1] ?? 'this need';
    return { paragraph: `${need.replace(/\.$/, '')}: yes. We do this for every customer on every plan, and you can check it yourself in [name the page or document that proves it].` };
  }
  return {
    product: /product name: (.*)/.exec(user)?.[1] ?? 'Your product',
    buyer: '200-person software company in Germany',
    need: 'See how people use our product without a data team',
    budget: '$5,000 to $15,000 a year',
    statusQuo: 'Spreadsheets and guesses',
    requirements: [
      { owner: 'security_legal', text: 'Customer data must stay in the EU', kind: 'deal_breaker' },
      { owner: 'technical_evaluator', text: 'Install without changes to our servers', kind: 'must_have' },
      { owner: 'champion', text: 'The team sees a first chart within a day', kind: 'must_have' },
      { owner: 'procurement', text: 'We know the yearly price before we grow', kind: 'must_have' },
    ],
  };
}

// ── Stand-in database: the same answers as the functions in Supabase ──
interface User { id: string; email: string }
const users = new Map<string, User>();
const accounts = new Map<string, Record<string, any>>();
const work = new Map<string, { state: unknown; updatedAt: string }>();
const used = new Map<string, number>();
const copies: { id: string; user: string; deal: string; createdAt: string; payload: any }[] = [];
const runs: { id: number; user: string; deal: string; snapshotId: string; variant: string; createdAt: string; payload: any }[] = [];
const jobs: Record<string, any>[] = [];
const now = () => new Date().toISOString();
const seen = (j: Record<string, any>) => ({ id: j.id, dealId: j.deal, status: j.status, done: j.done, total: j.queue.length, error: j.error, by: j.payload.by });

const FN: Fn = {
  saas_me: (_, me) => {
    const acc = accounts.get(me ?? '');
    // Stripe's ids never go to the browser.
    return acc ? { ...acc, stripeCustomerId: undefined, stripeSubscriptionId: undefined } : null;
  },
  saas_start: (a, me) => {
    const u = [...users.values()].find((x) => x.id === me)!;
    const free = a.p_plan === 'free';
    const acc = {
      product: a.p_product, email: u.email, name: a.p_profile?.name ?? '', company: a.p_profile?.company ?? null, role: a.p_profile?.role ?? null, meta: {}, plan: a.p_plan, status: free ? 'free' : 'trialing',
      billing: 'monthly', trialEndsAt: free ? null : new Date(Date.now() + 14 * 86_400_000).toISOString(), currentPeriodEnd: null, cancelAtPeriodEnd: false, hasBilling: false, effective: a.p_plan, trialExpired: false, createdAt: now(),
    };
    accounts.set(u.id, acc);
    return acc;
  },
  saas_usage: (_, me) => used.get(me ?? '') ?? 0,
  saas_ws_get: (_, me) => work.get(me ?? '') ?? null,
  saas_ws_put: (a, me) => {
    const at = now();
    work.set(me!, { state: a.p_state, updatedAt: at });
    return at;
  },
  saas_server_account: (a) => {
    const acc = accounts.get(a.p_user);
    return acc ? { ...acc, userId: a.p_user } : null;
  },
  saas_server_use: (a) => {
    const n = (used.get(a.p_user) ?? 0) + a.p_units;
    if (a.p_units > 0 && n > a.p_limit) return -1;
    used.set(a.p_user, Math.max(0, n));
    return Math.max(0, n);
  },
  saas_foil_runs: (a, me) => ({
    snapshots: copies.filter((c) => c.user === me && c.deal === a.p_deal).map((c) => ({ id: c.id, createdAt: c.createdAt, vendors: c.payload.vendors })),
    runs: runs.filter((r) => r.user === me && r.deal === a.p_deal).map((r) => ({ ...r.payload, id: r.id, snapshotId: r.snapshotId, variant: r.variant, createdAt: r.createdAt })),
  }),
  saas_foil_server_snapshot: (a) => copies.find((c) => c.id === a.p_id && c.user === a.p_user)?.payload ?? null,
  saas_foil_server_save: (a) => {
    if (a.p_kind === 'snapshot') {
      if (!copies.some((c) => c.id === a.p.id)) copies.push({ id: a.p.id, user: a.p_user, deal: a.p.dealId, createdAt: now(), payload: a.p.payload });
      return { id: a.p.id };
    }
    const id = runs.length + 1;
    runs.push({ id, user: a.p_user, deal: a.p.dealId, snapshotId: a.p.snapshotId, variant: a.p.variant, createdAt: now(), payload: a.p.payload });
    return { id };
  },
};
// The same steps as supabase/foil_jobs.sql.
if (JOBS)
  Object.assign(FN, {
    saas_foil_job_start: (a) => {
      let j = jobs.find((x) => x.user === a.p_user && x.deal === a.p_deal && x.status === 'running');
      if (!j) jobs.push((j = { id: randomUUID(), token: randomUUID(), user: a.p_user, deal: a.p_deal, status: 'running', done: 0, misses: 0, claims: 0, error: null, queue: a.p_queue, payload: a.p_payload, origin: a.p_origin, until: Date.now() }));
      return seen(j);
    },
    saas_foil_job_claim: (a) => {
      const j = jobs.find((x) => x.id === a.p_id && x.status === 'running' && x.until <= Date.now() && (x.user === a.p_user || x.token === a.p_token));
      if (!j) return null;
      Object.assign(j, { lease: randomUUID(), until: Date.now() + 130_000, claims: j.claims + 1 });
      return { ...seen(j), userId: j.user, lease: j.lease, misses: j.misses, origin: j.origin, queue: j.queue, payload: j.payload };
    },
    saas_foil_job_report: (a) => {
      const j = jobs.find((x) => x.id === a.p_id)!;
      if (j.lease !== a.p_lease) return seen(j);
      const ok = a.p_error === null;
      if (j.status === 'running') j.status = ok && j.done + 1 >= j.queue.length ? 'done' : !ok && (a.p_final || j.misses >= 1) ? 'failed' : 'running';
      Object.assign(j, { done: j.done + (ok ? 1 : 0), misses: ok ? 0 : j.misses + 1, error: a.p_error, lease: null, until: Date.now() + (ok ? 0 : 20_000) });
      return seen(j);
    },
    saas_foil_job: (a, me) => {
      const j = jobs.filter((x) => x.user === me && x.deal === a.p_deal).at(-1);
      return j ? seen(j) : null;
    },
    saas_foil_job_stop: (a, me) => {
      const j = jobs.find((x) => x.id === a.p_id && x.user === me && x.status === 'running');
      if (j) j.status = 'stopped';
      return null;
    },
  } satisfies Fn);
if (TEAM) Object.assign(FN, teamFunctions({ users, accounts, used, copies, runs, jobs, seen }));

const sharedWith = (user: string, deal: string) => !!(FN.saas_foil_team?.({}, user) as { tests?: { id: string }[] } | null)?.tests?.some((t) => t.id === deal);
const books = newBooks();
if (PAY) Object.assign(FN, chargeFunctions({ users, accounts, used, copies, runs, jobs, sharedWith }, books));

const token = (u: User) => ['{"alg":"none"}', JSON.stringify({ sub: u.id, email: u.email, exp: 4102444800 }), 'x'].map((s) => Buffer.from(s).toString('base64url')).join('.');
const session = (u: User) => ({ access_token: token(u), refresh_token: u.email, token_type: 'bearer', expires_in: 86_400, user: person(u) });
const person = (u: User) => ({ id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, identities: [{ id: u.id }], created_at: now() });
const from = (auth?: string | null): string | null => {
  try {
    return JSON.parse(Buffer.from((auth ?? '').split('.')[1], 'base64url').toString()).sub ?? null;
  } catch {
    return null;
  }
};
/** Any email and password work. The same email is the same person. */
const enter = (email: string) => users.get(email) ?? users.set(email, { id: randomUUID(), email }).get(email)!;

function standin(path: string, body: any, auth: string | null): Response {
  const me = from(auth);
  const fn = /\/rpc\/(\w+)$/.exec(path)?.[1];
  // Signed in from before this was started. Real sign-ins outlive a restart, so this one does too.
  if (me && ![...users.values()].some((u) => u.id === me)) {
    const email = JSON.parse(Buffer.from(auth!.split('.')[1], 'base64url').toString()).email as string;
    if (!users.has(email)) users.set(email, { id: me, email });
  }
  if (fn) {
    if (!Object.hasOwn(FN, fn)) return Response.json({ code: 'PGRST202', message: `${fn} is not installed` }, { status: 404 });
    try {
      return Response.json(FN[fn](body ?? {}, me) ?? null);
    } catch (e) {
      if (e instanceof Refused) return Response.json({ code: 'P0001', message: e.message }, { status: 400 });
      throw e;
    }
  }
  if (/\/auth\/v1\/(token|signup)$/.test(path)) return Response.json(session(enter(body?.email ?? body?.refresh_token ?? 'local@example.com')));
  if (/\/auth\/v1\/user$/.test(path)) {
    const u = [...users.values()].find((x) => x.id === me);
    return u ? Response.json(person(u)) : Response.json({ message: 'unknown' }, { status: 401 });
  }
  return new Response(null, { status: 204 });
}

// ── What the endpoints reach for on the internet ──
const real = globalThis.fetch;
const lookup = dns.lookup;
dns.lookup = (async (h: string, o: object) => (Object.hasOwn(PAGES, h) ? [{ address: '93.184.216.34', family: 4 }] : lookup(h, o))) as typeof dns.lookup;
syncBuiltinESMExports();
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname === 'api.stripe.com' && PAY) return stripe.api(url, init?.method ?? 'GET', String(init?.body ?? ''));
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
  if (url.href.startsWith(DB)) return standin(url.pathname, body, new Headers(init?.headers).get('authorization'));
  if (Object.hasOwn(PAGES, url.hostname)) return new Response(PAGES[url.hostname], { headers: { 'content-type': 'text/html' } });
  if (url.hostname === 'generativelanguage.googleapis.com') {
    await sleep(DELAY);
    const [system, user] = [body.systemInstruction?.parts?.[0]?.text ?? '', body.contents?.[0]?.parts?.[0]?.text ?? ''];
    const text = JSON.stringify(model(system, user));
    return Response.json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: Math.ceil((system.length + user.length) / 4), candidatesTokenCount: Math.ceil(text.length / 4) }, modelVersion: 'stand-in' });
  }
  if (url.hostname === 'api.resend.com') {
    console.log(`\n[email] to ${body.to}: ${body.subject}\n${body.text}\n`);
    return Response.json({ id: 'standin' });
  }
  if (/stripe|supabase|groq/.test(url.hostname)) throw new Error(`${url.hostname} is not available in the local stand-in`);
  return real(input, init);
};

const { createServer } = await import('vite');
const { POST } = await import('../api/runs/[action].js');
const { POST: BILLING } = await import('../api/billing/[action].js');
const stripe = stripeStandIn({ base: `${ORIGIN}/standin-stripe`, whsec: 'whsec_standin', webhook: (r) => BILLING(new Request(`${ORIGIN}/api/billing/webhook`, r)) });
const read = async (req: IncomingMessage) => {
  const parts: Buffer[] = [];
  for await (const p of req) parts.push(p as Buffer);
  return Buffer.concat(parts);
};
const vite = await createServer({ server: { middlewareMode: true, hmr: { port: PORT + 1000 } }, appType: 'spa' });
createHttp(async (req, res) => {
  const url = new URL(req.url ?? '/', ORIGIN);
  const send = async (r: Response) => {
    r.headers.forEach((v, k) => res.setHeader(k, v));
    res.statusCode = r.status;
    res.end(Buffer.from(await r.arrayBuffer()));
  };
  try {
    if (url.pathname.startsWith('/standin/')) {
      // The second person's page has another address, so the browser asks first.
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] ?? '*');
      if (req.method === 'OPTIONS') return void res.writeHead(204).end();
      const raw = (await read(req)).toString();
      return await send(standin(url.pathname, raw ? JSON.parse(raw) : undefined, req.headers.authorization ?? null));
    }
    if (PAY && url.pathname.startsWith('/standin-stripe/')) return await send(await stripe.page(url.pathname.slice('/standin-stripe'.length) + url.search, req.method ?? 'GET', (await read(req)).toString()));
    // The app shares a few files with the server, and Vite serves those from /api/_lib.
    if (url.pathname.startsWith('/api/') && !url.pathname.endsWith('.ts')) {
      const raw = await read(req);
      const pays = url.pathname.startsWith('/api/billing/') && PAY;
      if (req.method !== 'POST' || (!pays && !url.pathname.startsWith('/api/runs/'))) return await send(Response.json({ error: 'Payments are off here. Start it with: npm run local -- pay' }, { status: 404 }));
      return await send(await (pays ? BILLING : POST)(new Request(url, { method: 'POST', headers: { authorization: req.headers.authorization ?? '', 'content-type': 'application/json' }, body: new Uint8Array(raw) })));
    }
  } catch (e) {
    console.error(e);
    return void send(Response.json({ error: 'The local stand-in failed. See the terminal.' }, { status: 500 }));
  }
  vite.middlewares(req, res);
}).listen(PORT, 'localhost', () => console.log(`Foil with stand-ins: ${ORIGIN}\nSign in with any email and password. Try https://acme.example`));

// The schedule in the database: wakes tests that no open page has worked on for a while.
if (JOBS)
  setInterval(() => {
    for (const j of jobs.filter((x) => x.status === 'running' && x.until < Date.now() - 6_000))
      void POST(new Request(`${ORIGIN}/api/runs/step`, { method: 'POST', body: JSON.stringify({ jobId: j.id, token: j.token }) })).catch(console.error);
  }, 3_000);
