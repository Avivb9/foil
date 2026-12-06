// Live mode: anyone can put their own positioning in front of the committee.
// Guardrails live in the database (kill switch, daily caps, per-IP caps, unlock
// codes), so they hold across every serverless instance and can be changed
// without a deploy. IPs and codes are only ever stored as salted hashes.
import { createHash, randomBytes } from 'node:crypto';
import { ROLE_KEYS, type DealBrief, type RoleKey } from './agent.js';

async function rpc<T>(op: string, body: Record<string, unknown>): Promise<T> {
  const url = process.env.FOIL_SUPABASE_URL;
  const key = process.env.FOIL_SUPABASE_KEY;
  const secret = process.env.FOIL_INGEST_SECRET;
  if (!url || !key || !secret) throw new Error('storage not configured');
  const res = await fetch(`${url}/rest/v1/rpc/live_rpc`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({ tool: 'foil', secret, op, body }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`live ${op} ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as T;
}

export interface Gate {
  ok: boolean;
  mode?: 'code' | 'public';
  label?: string;
  remaining?: number;
  reason?: 'paused' | 'bad_code' | 'code_expired' | 'code_used_up' | 'daily_cap' | 'ip_cap';
}

export const GATE_MESSAGES: Record<NonNullable<Gate['reason']>, string> = {
  paused: 'Live runs are paused right now (kill switch on). The replay still works.',
  bad_code: 'That access code isn’t valid.',
  code_expired: 'That access code has expired.',
  code_used_up: 'That access code has used all its runs.',
  daily_cap: 'Today’s free live runs are used up. Use an access code, or watch the replay.',
  ip_cap: 'You’ve used your free live runs for today. Use an access code, or watch the replay.',
};

const salt = () => process.env.FOIL_INGEST_SECRET ?? 'foil';
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const ipHash = (req: Request) =>
  hash(`${salt()}:${(req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim()}`).slice(0, 20);
export const newId = () => randomBytes(6).toString('base64url');

export const gate = (kind: string, sessionId: string, ip: string, code?: string | null) =>
  rpc<Gate>('gate', { kind, sessionId, ipHash: ip, ...(code ? { codeHash: hash(code.trim().toUpperCase()) } : {}) });

export const logEvent = (e: {
  kind: string;
  sessionId?: string;
  ipHash?: string;
  codeLabel?: string;
  ok?: boolean;
  latencyMs?: number;
  payload?: unknown;
}) => rpc('event', e).catch(() => null); // telemetry must never break a run

export const saveSession = (id: string, payload: unknown) => rpc('save_session', { id, payload });
export const getSession = <T>(id: string) => rpc<T | null>('get_session', { id });
export const metrics = () => rpc<Record<string, unknown>>('metrics', {});

// ─── Input validation ──────────────────────────────────────────────────────

export interface LiveVendor {
  name: string;
  urls: string[];
  text?: string; // pasted copy (e.g. an unpublished draft), used instead of fetching
  yours?: boolean;
}

const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);

export function cleanBrief(raw: any): DealBrief {
  const reqs = Array.isArray(raw?.requirements) ? raw.requirements.slice(0, 5) : [];
  if (!reqs.length) throw new Error('add at least one requirement');
  return {
    id: clip(raw?.id, 60) || 'live',
    buyer: clip(raw?.buyer, 300),
    need: clip(raw?.need, 300),
    stack: (Array.isArray(raw?.stack) ? raw.stack : []).slice(0, 8).map((s: unknown) => clip(s, 40)).filter(Boolean),
    budget: clip(raw?.budget, 200),
    statusQuo: clip(raw?.statusQuo, 200),
    requirements: reqs.map((r: any, i: number) => {
      const owner = r?.owner as RoleKey;
      if (!ROLE_KEYS.includes(owner)) throw new Error(`requirement ${i + 1}: unknown owner`);
      const text = clip(r?.text, 200);
      if (text.length < 4) throw new Error(`requirement ${i + 1} needs a description`);
      let terms = (Array.isArray(r?.terms) ? r.terms : []).slice(0, 20).map((t: unknown) => clip(t, 40).toLowerCase()).filter(Boolean);
      // no keywords given: retrieve on the requirement's own words
      if (!terms.length) terms = [...new Set(text.toLowerCase().split(/[^a-z0-9-]+/).filter((w) => w.length >= 4))].slice(0, 12);
      return {
        id: clip(r?.id, 6) || `R${i + 1}`,
        kind: r?.kind === 'deal_breaker' ? 'deal_breaker' : 'must_have',
        text,
        owner,
        terms,
      };
    }),
  };
}

export function cleanVendors(raw: any): LiveVendor[] {
  const vs = Array.isArray(raw) ? raw.slice(0, 4) : [];
  if (vs.length < 2) throw new Error('add your product and at least one competitor');
  return vs.map((v: any, i: number) => {
    const name = clip(v?.name, 40);
    if (!name) throw new Error(`vendor ${i + 1} needs a name`);
    const urls = (Array.isArray(v?.urls) ? v.urls : []).slice(0, 2).map((u: unknown) => clip(u, 300)).filter(Boolean);
    const text = clip(v?.text, 12000);
    if (!urls.length && !text) throw new Error(`${name}: add a URL or paste the page copy`);
    return { name, urls, ...(text ? { text } : {}), yours: i === 0 };
  });
}

export const countEvents = (sessionId: string, kind: string) => rpc<number>('count', { sessionId, kind });
