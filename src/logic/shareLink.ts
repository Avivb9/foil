import { LENSES } from '../data/personas';
import { cleanPageReport, str, type PageReport } from './pageReport';
import { COMPONENT_KEYS, DEFAULT_WEIGHTS } from './scoring';
import type { Fields, Persona, PressureMode, Report, StatementRead, Weights } from './types';

/**
 * A share link carries the whole report after the #, so it opens for anyone, without an
 * account and without a copy on a server. Browsers never send that part of an address.
 */
export type Shared = { kind: 'page'; report: PageReport } | { kind: 'positioning'; report: Report; personas: Persona[]; weights: Weights };

/** Past this, some mail and chat apps cut a link short. */
export const LONG_LINK = 8000;
const MAX_LINK = 60_000;
const MAX_JSON = 400_000;

const toUrl = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromUrl = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function through(bytes: Uint8Array, by: { readable: ReadableStream; writable: WritableStream }, max = Infinity): Promise<Uint8Array> {
  const writer = by.writable.getWriter();
  // Errors surface on the reading side.
  writer.write(bytes).then(() => writer.close()).catch(() => undefined);
  const reader = by.readable.getReader() as ReadableStreamDefaultReader<Uint8Array>;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      void reader.cancel().catch(() => undefined);
      throw new Error('too large');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function pack(s: Shared): Promise<string> {
  const { report } = s;
  // Ids say nothing to the reader, and the test itself stays private.
  const sent = s.kind === 'page' ? { ...s, report: { ...report, id: '', dealId: '' } } : { ...s, report: { ...report, id: '', sparId: '', slug: '' } };
  const bytes = new TextEncoder().encode(JSON.stringify(sent));
  return typeof CompressionStream === 'undefined' ? `0${toUrl(bytes)}` : `1${toUrl(await through(bytes, new CompressionStream('deflate-raw')))}`;
}

/** Null when the link is cut short, changed or not a report. */
export async function unpack(code: string): Promise<Shared | null> {
  try {
    if (code.length > MAX_LINK) return null;
    const bytes = fromUrl(code.slice(1));
    const json = code[0] === '1' ? await through(bytes, new DecompressionStream('deflate-raw'), MAX_JSON) : code[0] === '0' ? bytes : null;
    if (!json || json.length > MAX_JSON) return null;
    const raw = JSON.parse(new TextDecoder().decode(json)) as Record<string, unknown>;
    if (raw.kind === 'page') {
      const report = cleanPageReport(raw.report);
      return report && { kind: 'page', report };
    }
    return raw.kind === 'positioning' ? cleanPositioning(raw) : null;
  } catch {
    return null;
  }
}

function cleanPositioning(raw: Record<string, unknown>): Shared | null {
  const r = (raw.report ?? {}) as Record<string, unknown>;
  const s = (r.snapshot ?? {}) as Record<string, unknown>;
  const f = (s.fields ?? {}) as Record<string, unknown>;
  const company = str(s.company, 80);
  const personas = (Array.isArray(raw.personas) ? raw.personas : []).slice(0, 12).flatMap((p: Record<string, unknown>): Persona[] => {
    const lens = (Object.keys(LENSES) as Persona['lens'][]).find((l) => l === p?.lens);
    return lens && str(p.id) ? [{ id: str(p.id, 40), name: str(p.name, 80), role: str(p.role, 120), lens, bio: str(p.bio, 600), color: /^#[0-9a-f]{6}$/i.test(str(p.color)) ? str(p.color) : '#1c3f7c', enabled: true }] : [];
  });
  if (!company || !personas.length) return null;
  const w = (raw.weights ?? {}) as Record<string, unknown>;
  const weigh = (k: keyof Weights) => (typeof w[k] === 'number' && (w[k] as number) >= 0 && (w[k] as number) <= 100 ? (w[k] as number) : DEFAULT_WEIGHTS[k]);
  const when = (x: unknown) => (Number.isNaN(Date.parse(str(x))) ? new Date(0).toISOString() : str(x, 40));
  const reads = (Array.isArray(r.reads) ? r.reads : []).slice(0, 24).map((x: Record<string, unknown>): StatementRead => ({
    at: when(x?.at),
    statement: str(x?.statement, 1200),
    buyers: '',
    model: str(x?.model, 60),
    answers: (Array.isArray(x?.answers) ? x.answers : []).slice(0, 5).map((a: Record<string, unknown>) => ({ role: str(a?.role, 40), buyer: Number(a?.buyer) || 1, stops: a?.stops === true, quote: str(a?.quote) || null, says: str(a?.says, 400), fix: str(a?.fix, 400) })),
  }));
  return {
    kind: 'positioning',
    personas,
    weights: Object.fromEntries(COMPONENT_KEYS.map((k) => [k, weigh(k)])) as Weights,
    report: {
      id: '',
      sparId: '',
      slug: '',
      title: str(r.title, 160) || `${company} positioning report`,
      createdAt: when(r.createdAt),
      createdBy: str(r.createdBy, 80),
      reads: reads.length ? reads : undefined,
      snapshot: {
        id: '',
        at: when(s.at),
        company,
        mode: (['friendly', 'tough', 'brutal'] as PressureMode[]).find((m) => m === s.mode) ?? 'tough',
        personaIds: personas.map((p) => p.id),
        fields: Object.fromEntries(COMPONENT_KEYS.map((k) => [k, str(f[k], 1200)])) as Fields,
      },
    },
  };
}
