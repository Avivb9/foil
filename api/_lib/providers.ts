// Model provider adapters. One function, two providers, same return shape,
// so the committee code never knows which model family it is talking to.
import { openMeter, type Meter } from './spend.js';

export type Provider = 'gemini' | 'groq';

export interface ModelCall {
  provider: Provider;
  model?: string;
  system: string;
  user: string;
  temperature?: number;
  apiKey?: string; // BYOK in live mode; falls back to server env
  /** Longest wait for one reply. */
  timeoutMs?: number;
}

export interface ModelResult {
  provider: Provider;
  model: string;
  text: string;
  inputTokens: number | null;
  /** Everything billed as output, thinking included. */
  outputTokens: number | null;
  latencyMs: number;
  /** exact version the provider says it served (aliases like *-latest resolve here) */
  modelVersion: string | null;
  rateLimit: Record<string, string>; // whatever limit headers the provider returns
}

export const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: process.env.FOIL_GEMINI_MODEL || 'gemini-3.5-flash-lite',
  groq: process.env.FOIL_GROQ_MODEL || 'openai/gpt-oss-120b',
};

export class ProviderError extends Error {
  constructor(
    message: string,
    public provider: Provider,
    public status: number,
    public body: string,
  ) {
    super(message);
  }
}

function pickHeaders(h: Headers, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  h.forEach((v, k) => {
    if (k.toLowerCase().startsWith(prefix) || k.toLowerCase() === 'retry-after') out[k] = v;
  });
  return out;
}

const CALL_TIMEOUT_MS = 45_000;

/** One request with a time limit. A slow or dropped connection becomes an error that can be retried. */
async function ask(provider: Provider, url: string, init: RequestInit, timeoutMs = CALL_TIMEOUT_MS): Promise<{ res: Response; body: string }> {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    return { res, body: await res.text() };
  } catch (e) {
    const slow = (e as Error).name === 'TimeoutError';
    throw new ProviderError(slow ? `${provider} took too long` : `${provider} did not answer`, provider, slow ? 504 : 503, '');
  }
}

async function callGemini(c: ModelCall): Promise<ModelResult> {
  const key = c.apiKey || process.env.GEMINI_API_KEY;
  if (!key) throw new ProviderError('GEMINI_API_KEY missing', 'gemini', 500, '');
  const model = c.model || DEFAULT_MODELS.gemini;
  const t0 = Date.now();
  const { res, body } = await ask(
    'gemini',
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: c.system }] },
        contents: [{ role: 'user', parts: [{ text: c.user }] }],
        generationConfig: {
          temperature: c.temperature ?? 1,
          responseMimeType: 'application/json',
        },
      }),
    },
    c.timeoutMs,
  );
  if (!res.ok) throw new ProviderError(`Gemini ${res.status}`, 'gemini', res.status, body.slice(0, 2000));
  const json = JSON.parse(body);
  const text = (json.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  return {
    provider: 'gemini',
    model,
    text,
    inputTokens: json.usageMetadata?.promptTokenCount ?? null,
    outputTokens: json.usageMetadata?.candidatesTokenCount == null ? null : json.usageMetadata.candidatesTokenCount + (json.usageMetadata.thoughtsTokenCount ?? 0),
    latencyMs: Date.now() - t0,
    modelVersion: json.modelVersion ?? null,
    rateLimit: pickHeaders(res.headers, 'x-ratelimit'),
  };
}

async function callGroq(c: ModelCall): Promise<ModelResult> {
  const key = c.apiKey || process.env.GROQ_API_KEY;
  if (!key) throw new ProviderError('GROQ_API_KEY missing', 'groq', 500, '');
  const model = c.model || DEFAULT_MODELS.groq;
  const t0 = Date.now();
  const { res, body } = await ask('groq', 'https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: c.temperature ?? 1,
      response_format: { type: 'json_object' },
      max_completion_tokens: 3000,
      // gpt-oss reasons before answering; reasoning tokens count against the 8K TPM free limit
      ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
      messages: [
        { role: 'system', content: c.system },
        { role: 'user', content: c.user },
      ],
    }),
  }, c.timeoutMs);
  if (!res.ok) throw new ProviderError(`Groq ${res.status}`, 'groq', res.status, body.slice(0, 2000));
  const json = JSON.parse(body);
  return {
    provider: 'groq',
    model,
    text: json.choices?.[0]?.message?.content ?? '',
    inputTokens: json.usage?.prompt_tokens ?? null,
    outputTokens: json.usage?.completion_tokens ?? null,
    latencyMs: Date.now() - t0,
    modelVersion: json.model ?? null,
    rateLimit: pickHeaders(res.headers, 'x-ratelimit'),
  };
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Calls the provider with retries on rate limits and overload (429/5xx).
 * Backoff: honours Retry-After when present, else 3s, 6s, 12s, 24s, 30s (+ jitter).
 * Each attempt is counted so batch reports can show how often we were throttled.
 * budgetMs caps all attempts together, for callers that must answer before their own time limit.
 * Every call that Foil pays for comes through here, so this is where the monthly limit is kept.
 */
export async function callModel(c: ModelCall, maxAttempts = 6, budgetMs = Infinity): Promise<ModelResult & { attempts: number }> {
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  // Someone who brings their own key pays their own bill.
  const meter = c.apiKey ? null : await openMeter(c.model || DEFAULT_MODELS[c.provider], c.system.length + c.user.length);
  try {
    return await attempts(c, maxAttempts, left, meter);
  } finally {
    await meter?.close();
  }
}

async function attempts(c: ModelCall, maxAttempts: number, left: () => number, meter: Meter | null): Promise<ModelResult & { attempts: number }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const r = await (c.provider === 'gemini' ? callGemini : callGroq)({ ...c, timeoutMs: Math.max(1, Math.min(c.timeoutMs ?? CALL_TIMEOUT_MS, left())) });
      meter?.used(r.inputTokens, r.outputTokens);
      return { ...r, attempts: attempt };
    } catch (e) {
      lastErr = e;
      const pe = e as ProviderError;
      // Refused calls are free. One that was cut off, or came back broken, may not be.
      if (!(pe instanceof ProviderError) || pe.status === 504) meter?.lost();
      // Groq returns 400 json_validate_failed when the model emits malformed JSON: worth one more try.
      const retryable = pe instanceof ProviderError && (RETRYABLE.has(pe.status) || (pe.status === 400 && pe.body.includes('json_validate_failed')));
      if (!retryable || attempt === maxAttempts) throw e;
      const retryAfter = Number(pe.body.match(/"retryDelay":\s*"(\d+)s"/)?.[1] ?? NaN);
      const wait = Math.min(Number.isFinite(retryAfter) ? retryAfter * 1000 : 3000 * 2 ** (attempt - 1), 30_000) + Math.random() * 1500;
      // Give up while there is still time to report it, instead of starting a call that cannot finish.
      if (left() < wait + 10_000) throw e;
      await sleep(wait);
    }
  }
  throw lastErr;
}

/** Parse a model's JSON reply, tolerating ```json fences. */
export function parseJson<T>(text: string): T {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(cleaned) as T;
}
