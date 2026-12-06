// /api/live — the production API behind the Live page. One router, so the
// project stays inside the free plan's function limit.
//
//   GET  ?op=session&id=…      a saved run (shareable link)
//   GET  ?op=metrics            usage · quality · impact · guardrails
//   POST {op:'freeze'}          gate, snapshot the pages, open a session
//   POST {op:'agent'}           one committee member reads and judges (5 per run, in parallel from the client)
//   POST {op:'decide'}          code decides the deal from the five verdict sets
//   POST {op:'suggest'}         draft a proof paragraph for a blocker (needs PMM approval)
//   POST {op:'rerun'}           apply approved edits to a copy of the frozen pages
//   POST {op:'push'}            send the result to Slack or a monday.com board
import { createHash } from 'node:crypto';
import { ROLE_KEYS, runAgent, type AgentRun, type DealBrief, type RoleKey, type Vendor } from './_lib/agent.js';
import { decide, type Outcome } from './_lib/committee.js';
import { applyEdits, draftFix, type FixDraft } from './_lib/fix.js';
import {
  cleanBrief,
  cleanVendors,
  countEvents,
  gate,
  GATE_MESSAGES,
  getSession,
  ipHash,
  logEvent,
  metrics,
  newId,
  saveSession,
  type LiveVendor,
} from './_lib/live.js';
import { pushMonday, pushSlack } from './_lib/push.js';
import { snapshotPage, type PageSnapshot } from './_lib/snapshot.js';
import { getSnapshot, saveSnapshot } from './_lib/store.js';

export const config = { maxDuration: 60 };

const APP = 'https://foil-seven.vercel.app';
const MAX_AGENT_CALLS = 10; // baseline + one re-run
const MAX_SUGGESTS = 6;

export interface Phase {
  snapshotId: string;
  agents?: AgentRun[];
  outcome?: Outcome;
  at?: string;
}
export interface Session {
  id: string;
  createdAt: string;
  mode: 'live' | 'replay';
  template: string;
  brief: DealBrief;
  vendors: LiveVendor[];
  pages: { vendor: string; url: string; status: number; chars: number; truncated: boolean; error?: string }[];
  baseline: Phase;
  fixes?: FixDraft[];
  approved?: { vendor: string; url: string; requirement: string; heading: string; paragraph: string; edited: boolean }[];
  after?: Phase;
  access: { mode: string; label?: string };
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const fail = (msg: string, status = 400) => json({ error: msg }, status);

export async function GET(request: Request): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const op = q.get('op');
  try {
    if (op === 'session') {
      const s = await getSession<Session>(String(q.get('id') ?? '').slice(0, 40));
      return s ? json(s) : fail('not found', 404);
    }
    if (op === 'metrics') return json(summarise(await metrics()));
    return fail('unknown op');
  } catch (e) {
    return fail((e as Error).message, 500);
  }
}

export async function POST(request: Request): Promise<Response> {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return fail('send JSON');
  }
  const ip = ipHash(request);
  const t0 = Date.now();
  try {
    switch (body?.op) {
      case 'freeze':
        return await freeze(body, ip, t0);
      case 'agent':
        return await agent(body, ip, t0);
      case 'decide':
        return await decideOp(body);
      case 'suggest':
        return await suggest(body, ip, t0);
      case 'approve':
        await logEvent({ kind: 'approve', sessionId: body.sessionId, ipHash: ip, payload: { edited: !!body.edited, placeholdersLeft: Number(body.placeholdersLeft ?? 0) } });
        return json({ ok: true });
      case 'rerun':
        return await rerun(body, ip);
      case 'push':
        return await push(body, ip);
      default:
        return fail('unknown op');
    }
  } catch (e) {
    const msg = (e as Error).message;
    await logEvent({ kind: `error:${body?.op}`, sessionId: body?.sessionId, ipHash: ip, ok: false, latencyMs: Date.now() - t0, payload: { msg: msg.slice(0, 300) } });
    return fail(friendly(msg), 502);
  }
}

function friendly(msg: string) {
  if (/Gemini 429|RESOURCE_EXHAUSTED/i.test(msg)) return 'The free model is rate-limited right now. Wait a minute and try again.';
  if (/Gemini 5\d\d|overloaded|high demand/i.test(msg)) return 'The model is overloaded right now. Try again in a minute.';
  return msg.slice(0, 300);
}

async function freeze(body: any, ip: string, t0: number) {
  const brief = cleanBrief(body.brief);
  const vendors = cleanVendors(body.vendors);
  const sessionId = newId();
  const g = await gate('committee', sessionId, ip, body.code);
  if (!g.ok) return json({ error: GATE_MESSAGES[g.reason!], gate: g }, 429);

  const frozen: Vendor[] = await Promise.all(
    vendors.map(async (v) => {
      const pages: PageSnapshot[] = [];
      if (v.text) pages.push(pastedPage(v.name, v.text));
      pages.push(...(await Promise.all(v.urls.map(snapshotPage))));
      return { name: v.name, pages };
    }),
  );
  const empty = frozen.filter((v) => v.pages.every((p) => p.chars < 300));
  if (empty.length) {
    return json(
      {
        error: `Couldn’t read ${empty.map((v) => v.name).join(' and ')} (the site blocked the reader or the page is empty). Paste that vendor’s copy instead.`,
        pages: pageStats(frozen),
      },
      422,
    );
  }
  const fp = createHash('sha256').update(frozen.flatMap((v) => v.pages.map((p) => p.sha256)).join('')).digest('hex').slice(0, 10);
  const snapshotId = `live-${brief.id}@${new Date().toISOString().slice(0, 10)}-${fp}`;
  await saveSnapshot({ id: snapshotId, dealId: brief.id, createdAt: new Date().toISOString(), vendors: frozen });

  const session: Session = {
    id: sessionId,
    createdAt: new Date().toISOString(),
    mode: 'live',
    template: String(body.template ?? 'custom').slice(0, 40),
    brief,
    vendors,
    pages: pageStats(frozen),
    baseline: { snapshotId },
    access: { mode: g.mode!, label: g.label },
  };
  await saveSession(sessionId, session);
  await logEvent({ kind: 'freeze', sessionId, ipHash: ip, codeLabel: g.label, latencyMs: Date.now() - t0, payload: { template: session.template, vendors: vendors.length } });
  return json({ session, gate: g });
}

function pastedPage(vendor: string, text: string): PageSnapshot {
  const clean = text.replace(/\r/g, '').trim();
  return {
    url: `pasted:${vendor.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    status: 200,
    fetchedAt: new Date().toISOString(),
    sha256: createHash('sha256').update(clean).digest('hex'),
    chars: clean.length,
    text: clean,
    truncated: false,
    fullChars: clean.length,
  };
}

const pageStats = (vs: Vendor[]) =>
  vs.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, status: p.status, chars: p.chars, truncated: p.truncated, ...(p.error ? { error: p.error } : {}) })));

async function loadSession(id: unknown): Promise<Session> {
  const s = await getSession<Session>(String(id ?? '').slice(0, 40));
  if (!s) throw new Error('session not found');
  if (s.mode !== 'live') throw new Error('this is a replay; start a live run to use the models');
  return s;
}

async function agent(body: any, ip: string, t0: number) {
  const s = await loadSession(body.sessionId);
  const role = body.role as RoleKey;
  if (!ROLE_KEYS.includes(role)) return fail('unknown role');
  const snapshotId = body.phase === 'after' ? s.after?.snapshotId : s.baseline.snapshotId;
  if (!snapshotId) return fail('nothing to run yet');
  if ((await countEvents(s.id, 'agent')) >= MAX_AGENT_CALLS) return fail('this run has used its model calls', 429);
  const snap = await getSnapshot<{ vendors: Vendor[] }>(snapshotId);
  if (!snap) return fail('snapshot not found', 404);
  const run = await runAgent({ role, brief: s.brief, vendors: snap.vendors, provider: 'gemini', charsPerVendor: 2800, maxAttempts: 3 });
  await logEvent({
    kind: 'agent',
    sessionId: s.id,
    ipHash: ip,
    latencyMs: Date.now() - t0,
    payload: { role, phase: body.phase ?? 'baseline', ...run.citationStats, tokens: (run.trace.inputTokens ?? 0) + (run.trace.outputTokens ?? 0), model: run.trace.modelVersion },
  });
  return json(run);
}

async function decideOp(body: any) {
  const s = await loadSession(body.sessionId);
  const agents = (Array.isArray(body.agents) ? body.agents : []) as AgentRun[];
  if (agents.length !== ROLE_KEYS.length || !ROLE_KEYS.every((r) => agents.some((a) => a.role === r))) return fail('need all five committee members');
  const outcome = decide(agents, s.brief);
  const phase = body.phase === 'after' ? 'after' : 'baseline';
  if (phase === 'after') {
    if (!s.after) return fail('no re-run in progress');
    s.after = { ...s.after, agents, outcome, at: new Date().toISOString() };
  } else {
    s.baseline = { ...s.baseline, agents, outcome, at: new Date().toISOString() };
  }
  await saveSession(s.id, s);
  const yours = s.vendors[0]?.name;
  await logEvent({
    kind: 'committee',
    sessionId: s.id,
    payload: { phase, result: outcome.result, winner: outcome.vendor ?? null, yourBlockers: outcome.blockers.filter((b) => b.vendor === yours).length },
  });
  return json({ outcome, session: s });
}

async function suggest(body: any, ip: string, t0: number) {
  const s = await loadSession(body.sessionId);
  if ((await countEvents(s.id, 'suggest')) >= MAX_SUGGESTS) return fail('this run has used its drafts', 429);
  const vendorName = s.vendors[0].name; // you only rewrite your own page
  const snap = await getSnapshot<{ vendors: Vendor[] }>(s.baseline.snapshotId);
  const vendor = snap?.vendors.find((v) => v.name === vendorName);
  if (!vendor) return fail('your pages are missing from the snapshot');
  const reqId = String(body.requirement ?? '');
  const owner = s.brief.requirements.find((r) => r.id === reqId)?.owner;
  const concerns = (s.baseline.agents ?? [])
    .filter((a) => a.role === owner)
    .flatMap((a) => a.vendors.filter((v) => v.vendor === vendorName).flatMap((v) => [v.topConcern, ...v.requirements.filter((r) => r.id === reqId).map((r) => r.note)]))
    .filter((x): x is string => !!x);
  const draft = await draftFix({ brief: s.brief, vendor, requirementId: reqId, concerns });
  s.fixes = [...(s.fixes ?? []).filter((f) => f.requirement !== reqId), draft];
  await saveSession(s.id, s);
  await logEvent({
    kind: 'suggest',
    sessionId: s.id,
    ipHash: ip,
    latencyMs: Date.now() - t0,
    payload: { placeholders: draft.toConfirm.length, grounded: draft.grounding.filter((g) => g.status.startsWith('verified')).length, groundingTotal: draft.grounding.length },
  });
  return json(draft);
}

async function rerun(body: any, ip: string) {
  const s = await loadSession(body.sessionId);
  if (!s.baseline.outcome) return fail('run the committee first');
  const yours = s.vendors[0].name;
  const edits = (Array.isArray(body.edits) ? body.edits : []).slice(0, 4).map((e: any) => ({
    vendor: yours,
    url: String(e.url ?? ''),
    requirement: String(e.requirement ?? ''),
    heading: String(e.heading ?? '').slice(0, 80),
    paragraph: String(e.paragraph ?? '').slice(0, 900),
    edited: !!e.edited,
  }));
  if (!edits.length) return fail('approve at least one paragraph');
  if (edits.some((e: { paragraph: string }) => /\[[^\]]+\]/.test(e.paragraph))) return fail('fill or delete every [bracketed] placeholder first');
  const snap = await getSnapshot<{ id: string; dealId: string; vendors: Vendor[] }>(s.baseline.snapshotId);
  if (!snap) return fail('snapshot not found', 404);
  const vendors = applyEdits(
    snap.vendors,
    edits.map((e: { url: string; heading: string; paragraph: string }) => ({ vendor: yours, url: e.url, insert: `${e.heading}\n${e.paragraph}` })),
  );
  const h = createHash('sha256').update(JSON.stringify(edits)).digest('hex').slice(0, 8);
  const snapshotId = `${s.baseline.snapshotId}~edit-${h}`;
  await saveSnapshot({ id: snapshotId, dealId: snap.dealId, createdAt: new Date().toISOString(), baseSnapshot: snap.id, vendors });
  s.approved = edits;
  s.after = { snapshotId };
  await saveSession(s.id, s);
  await logEvent({ kind: 'rerun', sessionId: s.id, ipHash: ip, payload: { edits: edits.length, edited: edits.filter((e: { edited: boolean }) => e.edited).length } });
  return json({ session: s });
}

async function push(body: any, ip: string) {
  const s = await getSession<Session>(String(body.sessionId ?? '').slice(0, 40));
  if (!s?.baseline.outcome) return fail('nothing to send yet');
  const summary = summaryFor(s);
  const t0 = Date.now();
  const r = body.target === 'monday' ? await pushMonday(String(body.token ?? ''), String(body.boardId ?? ''), summary) : await pushSlack(String(body.webhookUrl ?? ''), summary);
  await logEvent({ kind: 'push', sessionId: s.id, ipHash: ip, latencyMs: Date.now() - t0, payload: { target: body.target === 'monday' ? 'monday' : 'slack' } });
  return json(r);
}

const REQ = (s: Session, id: string) => s.brief.requirements.find((r) => r.id === id)?.text ?? id;
const OWNER: Record<RoleKey, string> = {
  economic_buyer: 'Economic buyer',
  technical_evaluator: 'Technical evaluator',
  champion: 'Champion',
  procurement: 'Procurement',
  security_legal: 'Security & legal',
};

export function summaryFor(s: Session) {
  const yours = s.vendors[0].name;
  const o = s.baseline.outcome!;
  const result = (x: Outcome) => (x.result === 'win' ? `${x.vendor} wins` : 'No decision');
  const mine = o.blockers.filter((b) => b.vendor === yours);
  const lines = [
    `*Deal:* ${s.brief.need}`,
    `*Committee result:* ${result(o)}`,
    mine.length
      ? `*What blocks ${yours}:* ${mine.map((b) => `${OWNER[b.owner]} on "${REQ(s, b.requirement)}" (${b.effective.replace('_', ' ')})`).join('; ')}`
      : `*${yours}* has no blockers.`,
  ];
  if (s.after?.outcome) {
    const after = s.after.outcome.blockers.filter((b) => b.vendor === yours).length;
    lines.push(`*After ${s.approved?.length ?? 0} approved edit(s):* ${result(s.after.outcome)} · ${yours} blockers ${mine.length} → ${after}`);
  }
  lines.push('_Every verdict quotes the page; code checks each quote and decides the deal._');
  return { title: `Foil: ${yours} in front of a buying committee`, lines, link: `${APP}/live?s=${s.id}` };
}

// ─── Metrics: the three layers ──────────────────────────────────────────────

function summarise(m: Record<string, any>) {
  const all = m.events ?? {};
  const wk = m.events7d ?? {};
  const q = (m.quality ?? []) as any[];
  const agents = q.filter((x) => x.role);
  const sum = (k: string) => agents.reduce((a, x) => a + Number(x[k] ?? 0), 0);
  const checked = sum('checked');
  const committees = Number(all.committee ?? 0);
  const approvals = q.filter((x) => 'edited' in x);
  return {
    usage: {
      committeeRuns: committees,
      committeeRuns7d: Number(wk.committee ?? 0),
      agentCalls: Number(all.agent ?? 0),
      fixDrafts: Number(all.suggest ?? 0),
      approvals: Number(all.approve ?? 0),
      reruns: Number(all.rerun ?? 0),
      pushes: Number(all.push ?? 0),
      sessions: Number(m.sessions ?? 0),
    },
    quality: {
      quotesChecked: checked,
      quotesVerified: checked ? sum('verified') / checked : null,
      metDowngraded: sum('downgraded'),
      draftsEditedByPMM: approvals.length ? approvals.filter((x) => x.edited).length / approvals.length : null,
    },
    impact: {
      // assumption shown in the UI: a manual competitive page teardown for one deal takes ~3 hours
      hoursGivenBack: Math.round(committees * 3),
      assumption: 'about 3 hours of manual competitive teardown per committee run',
    },
    reliability: { failures: Number(m.failures ?? 0), avgLatencyMs: m.avgLatencyMs ?? null },
    guardrails: { live: m.live === 'on', dailyCap: m.dailyCap ?? null, usedToday: m.usedToday ?? 0 },
  };
}
