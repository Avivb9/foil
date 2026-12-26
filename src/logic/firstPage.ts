import { TEAMS } from './flags';
import { readInvite } from './team';

/**
 * The page address typed on the landing page. It is kept in this browser until the
 * visitor has an account, then fills in the first brief.
 */
const KEY = 'foil-first-page-v1';

/** "acme.com/pricing" -> "https://acme.com/pricing". Null when it is not a public web address. */
export function normalisePage(input: string): string | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
  try {
    const u = new URL(hasScheme ? raw : `https://${raw}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password || u.port) return null;
    if (!/^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(u.hostname)) return null;
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}

const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'ac', 'gov']);

/** A starting guess for the product name, taken from the domain. The user can change it. */
export function nameFromPage(url: string): string {
  const parts = new URL(url).hostname.replace(/^www\./, '').split('.');
  const suffix = parts.length > 2 && SECOND_LEVEL.has(parts[parts.length - 2]) ? 2 : 1;
  const name = parts[parts.length - 1 - suffix] ?? parts[0];
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export const shortPage = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function saveFirstPage(url: string) {
  try {
    localStorage.setItem(KEY, url);
  } catch {
    /* Storage is off: the visitor types the address again in the brief. */
  }
}
export function readFirstPage(): string | null {
  try {
    const v = localStorage.getItem(KEY);
    return v ? normalisePage(v) : null;
  } catch {
    return null;
  }
}
export function clearFirstPage() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}

/** Where a new account lands: the invite it came with, its own page test if an address is waiting, else the list, where both starting points are. */
export const firstStop = () => (TEAMS && readInvite() ? `/join/${readInvite()}` : readFirstPage() ? '/deals/new' : '/deals');

/** Only paths on this site. A link from an email must never send someone elsewhere after sign-in. */
export const safeNext = (next: string | null, fallback: string) => (next && /^\/(?![/\\])/.test(next) && !/[\t\n\r]/.test(next) ? next : fallback);
