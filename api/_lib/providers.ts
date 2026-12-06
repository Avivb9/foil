// Model provider adapters. One function, two providers, same return shape,
// so the committee code never knows which model family it is talking to.

export type Provider = 'gemini' | 'groq';

export interface ModelCall {
  provider: Provider;
  model?: string;
  system: string;
  user: string;
  temperature?: number;
  apiKey?: string; // BYOK in live mode; falls back to server env
}

export interface ModelResult {
  provider: Provider;
  model: string;
  text: string;
  inputTokens: number | null;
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

async function callGemini(c: ModelCall): Promise<ModelResult> {
  const key = c.apiKey || process.env.GEMINI_API_KEY;
  if (!key) throw new ProviderError('GEMINI_API_KEY missing', 'gemini', 500, '');
  const model = c.model || DEFAULT_MODELS.gemini;
  const t0 = Date.now();
  const res = await fetch(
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
  );
  const body = await res.text();
  if (!res.ok) throw new ProviderError(`Gemini ${res.status}`, 'gemini', res.status, body.slice(0, 2000));
  const json = JSON.parse(body);
  const text = (json.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  return {
    provider: 'gemini',
    model,
    text,
    inputTokens: json.usageMetadata?.promptTokenCount ?? null,
    outputTokens: json.usageMetadata?.candidatesTokenCount ?? null,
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
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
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
  });
  const body = await res.text();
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
 */
export async function callModel(c: ModelCall, maxAttempts = 6): Promise<ModelResult & { attempts: number }> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const r = await (c.provider === 'gemini' ? callGemini(c) : callGroq(c));
      return { ...r, attempts: attempt };
    } catch (e) {
      lastErr = e;
      const pe = e as ProviderError;
      // Groq returns 400 json_validate_failed when the model emits malformed JSON: worth one more try.
      const retryable = pe instanceof ProviderError && (RETRYABLE.has(pe.status) || (pe.status === 400 && pe.body.includes('json_validate_failed')));
      if (!retryable || attempt === maxAttempts) throw e;
      const retryAfter = Number(pe.body.match(/"retryDelay":\s*"(\d+)s"/)?.[1] ?? NaN);
      const wait = Number.isFinite(retryAfter) ? retryAfter * 1000 : 3000 * 2 ** (attempt - 1);
      await sleep(Math.min(wait, 30_000) + Math.random() * 1500);
    }
  }
  throw lastErr;
}

/** Parse a model's JSON reply, tolerating ```json fences. */
export function parseJson<T>(text: string): T {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(cleaned) as T;
  } catch (e) {
    // Common small-model slips: trailing commas, text around the object, unescaped newlines in strings.
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    const body = (start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned)
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/"((?:[^"\\]|\\.)*)"/g, (m) => m.replace(/\n/g, '\\n').replace(/\t/g, '\\t'));
    try {
      return JSON.parse(body) as T;
    } catch {
      throw e;
    }
  }
}
