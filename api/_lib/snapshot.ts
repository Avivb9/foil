import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import type { PageEdit } from './edit.js';
import { htmlToText } from './extract.js';

export interface PageSnapshot {
  url: string;
  status: number;
  fetchedAt: string;
  sha256: string;
  chars: number;
  text: string;
  /** true when the extracted page was longer than the cap and got cut */
  truncated: boolean;
  fullChars: number;
  /** Why the page could not be used, in words the customer can act on. */
  error?: string;
  /** Set on a copy with one paragraph changed: words that are not published. */
  edit?: PageEdit;
}

const MAX_HTML_BYTES = 3_000_000;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 12_000;
export const MAX_PAGE_CHARS = Number(process.env.FOIL_MAX_PAGE_CHARS || 14000);
/** Below this there is not enough text to judge. */
export const MIN_PAGE_CHARS = 200;

/** An error whose message is safe and useful to show the customer. */
class PageError extends Error {}

// Networks a public web page never lives on.
const PRIVATE = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) PRIVATE.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 127], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) PRIVATE.addSubnet(net, bits, 'ipv6');

export const isPrivateIp = (ip: string) => {
  const v = isIP(ip);
  return v === 0 || PRIVATE.check(ip, v === 6 ? 'ipv6' : 'ipv4');
};

/** Allows only public web addresses. Checked again on every redirect. */
async function assertPublic(u: URL): Promise<void> {
  const h = u.hostname.toLowerCase();
  if (!/^https?:$/.test(u.protocol) || u.username || u.password || u.port || !h.includes('.') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.localhost') || isIP(h) || h.startsWith('['))
    throw new PageError('It is not a public web address.');
  let found: { address: string }[];
  try {
    found = await lookup(h, { all: true });
  } catch {
    throw new PageError('That address does not exist. Check the spelling.');
  }
  if (!found.length || found.some((a) => isPrivateIp(a.address))) throw new PageError('It is not a public web address.');
}

/** Follows redirects by hand, so a public page cannot lead Foil to a private one. */
async function open(raw: string, signal: AbortSignal): Promise<Response> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new PageError('It is not a public web address.');
  }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      signal,
      redirect: 'manual',
      headers: {
        'user-agent': 'FoilBot/0.1 (+https://github.com/Avivb9/foil; positioning research)',
        accept: 'text/html,application/xhtml+xml',
      },
    });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) return res;
    await res.body?.cancel().catch(() => undefined);
    url = new URL(next, url);
  }
  throw new PageError('The page keeps redirecting.');
}

/** Reads up to the cap, then stops the download. */
async function readBody(res: Response): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const out = new Uint8Array(MAX_HTML_BYTES);
  let n = 0;
  while (n < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(0, MAX_HTML_BYTES - n);
    out.set(part, n);
    n += part.length;
  }
  if (n >= MAX_HTML_BYTES) await reader.cancel().catch(() => undefined);
  return out.subarray(0, n);
}

/** Uses the character set the page declares, so accents and symbols match what a visitor sees. */
export function decodeHtml(bytes: Uint8Array, contentType: string): string {
  const declared =
    /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]+charset=["']?([\w-]+)/i.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 2048)))?.[1];
  try {
    return new TextDecoder(declared ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

function httpError(status: number): string {
  if (status === 404 || status === 410) return `The site says this page does not exist (${status}).`;
  if (status === 401 || status === 403 || status === 429) return `The site does not let Foil read this page (${status}).`;
  return `The site answered with an error (${status}).`;
}

export async function snapshotPage(raw: string): Promise<PageSnapshot> {
  const fetchedAt = new Date().toISOString();
  const empty = (status: number, error: string): PageSnapshot => ({ url: raw, status, fetchedAt, sha256: '', chars: 0, text: '', truncated: false, fullChars: 0, error });
  try {
    // One clock for the whole visit: redirects and the download count too.
    const res = await open(raw, AbortSignal.timeout(TIMEOUT_MS));
    const type = res.headers.get('content-type') ?? '';
    const refused = !res.ok ? httpError(res.status) : type && !/html|text\/plain/i.test(type) ? 'It is a file, not a web page. Use the page that links to it.' : null;
    if (refused) {
      // An error page has words too. The buyers must never read them as the vendor's page.
      await res.body?.cancel().catch(() => undefined);
      return empty(res.status, refused);
    }
    const full = htmlToText(decodeHtml(await readBody(res), type));
    const text = full.slice(0, MAX_PAGE_CHARS);
    return {
      url: raw,
      status: res.status,
      fetchedAt,
      sha256: createHash('sha256').update(text).digest('hex'),
      chars: text.length,
      text,
      truncated: full.length > MAX_PAGE_CHARS,
      fullChars: full.length,
    };
  } catch (e) {
    const slow = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
    return empty(0, e instanceof PageError ? e.message : slow ? 'The page took too long to answer.' : 'The site did not answer.');
  }
}
