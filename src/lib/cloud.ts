/**
 * Accounts, plan state and workspace sync (Supabase).
 * The publishable key is public by design; every table sits behind
 * security-definer functions that check the signed-in user (see the saas_* migrations).
 */
import { createClient, type Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { onTrial } from '../../api/_lib/plans';
import { CHARGE } from '../logic/flags';
import { formatDate } from '../logic/format';

export const PRODUCT = 'foil' as const;

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? 'https://luytidaiucfrofhprwkn.supabase.co';
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ?? 'sb_publishable_ieK4veyMvmxM9uflwSquxQ_AMsMqGPg';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: `${PRODUCT}-auth` },
});

export interface Account {
  product: string;
  email: string | null;
  name: string;
  company: string | null;
  role: string | null;
  meta: Record<string, unknown>;
  plan: string;
  status: 'free' | 'trialing' | 'active' | 'past_due' | 'canceled';
  billing: 'monthly' | 'annual';
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hasBilling: boolean;
  /** The plan whose limits apply right now ('free' once a trial lapses). */
  effective: string;
  trialExpired: boolean;
  createdAt: string;
}

export interface Profile {
  name: string;
  company?: string;
  role?: string;
  meta?: Record<string, unknown>;
}

interface CloudState {
  ready: boolean;
  session: Session | null;
  account: Account | null;
  /** Signed in but no account row yet for this product (e.g. confirmed on another device). */
  needsProfile: boolean;
}

export const useCloud = create<CloudState>(() => ({ ready: false, session: null, account: null, needsProfile: false }));

export const isSignedIn = () => !!useCloud.getState().session;

export function daysLeft(iso: string | null | undefined): number {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}

// ── Pending sign-up: kept until the email is confirmed and the account row exists ──
const PENDING = `${PRODUCT}-pending-signup`;
type Pending = { plan: string; profile: Profile };
const readPending = (): Pending | null => {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? 'null');
  } catch {
    return null;
  }
};
const writePending = (p: Pending) => localStorage.setItem(PENDING, JSON.stringify(p));
const clearPending = () => localStorage.removeItem(PENDING);

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  // P0001 is a refusal the database wrote for people. Anything else is technical, or empty.
  if (error) throw new Error(error.code === 'P0001' && error.message ? error.message : error.code === '42501' ? 'You are signed out. Sign in again, then try once more.' : 'Foil could not reach your account. Check your connection and try again.');
  return data as T;
}

export async function refreshAccount(): Promise<Account | null> {
  if (!useCloud.getState().session) return null;
  const acc = await rpc<Account | null>('saas_me', { p_product: PRODUCT });
  useCloud.setState({ account: acc, needsProfile: !acc });
  return acc;
}

/** Creates the account row (and the trial, for paid plans). Safe to call twice. */
export async function startAccount(plan: string, profile: Profile): Promise<Account> {
  const acc = await rpc<Account>('saas_start', { p_product: PRODUCT, p_plan: plan, p_profile: profile });
  clearPending();
  useCloud.setState({ account: acc, needsProfile: false });
  void startSync();
  return acc;
}

let loaded: string | null = null;
async function onSession(s: Session | null) {
  useCloud.setState({ session: s });
  if (!s) {
    loaded = null;
    stopSync();
    useCloud.setState({ account: null, needsProfile: false, ready: true });
    return;
  }
  if (loaded === s.user.id && useCloud.getState().account) return;
  loaded = s.user.id;
  try {
    let acc = await rpc<Account | null>('saas_me', { p_product: PRODUCT });
    const pending = readPending();
    if (!acc && pending) acc = await startAccount(pending.plan, pending.profile);
    useCloud.setState({ account: acc, needsProfile: !acc, ready: true });
    if (acc) void startSync();
  } catch (e) {
    console.warn('account load failed', e);
    useCloud.setState({ ready: true });
  }
}

let started = false;
export function initCloud() {
  if (started) return;
  started = true;
  supabase.auth.getSession().then(({ data }) => onSession(data.session));
  // Supabase warns against awaiting its own calls inside this callback; defer.
  supabase.auth.onAuthStateChange((_event, s) => {
    setTimeout(() => void onSession(s), 0);
  });
}

// ── Auth actions ──
const callback = (extra = '') => `${window.location.origin}/auth/callback${extra}`;

export async function signUp(input: { email: string; password: string; plan: string; profile: Profile }): Promise<{ needsConfirmation: boolean }> {
  writePending({ plan: input.plan, profile: input.profile });
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: { data: { saas_product: PRODUCT, name: input.profile.name }, emailRedirectTo: callback() },
  });
  if (error) throw new Error(friendly(error.message));
  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && (data.user.identities?.length ?? 0) === 0) throw new Error('That email already has an account. Sign in instead.');
  return { needsConfirmation: !data.session };
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(friendly(error.message));
}

export async function signInWithGitHub(next = '/app', scopes = 'read:user user:email') {
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: callback(`?next=${encodeURIComponent(next)}`), scopes } });
  if (error) throw new Error(friendly(error.message));
}

export async function sendReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: callback('?reset=1') });
  if (error) throw new Error(friendly(error.message));
}

/** Sends the sign-up confirmation again, for a link that expired or never arrived. */
export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: callback() } });
  if (error) throw new Error(friendly(error.message));
}

export async function setPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(friendly(error.message));
}

export async function signOut(to = '/') {
  await flushSync();
  await supabase.auth.signOut();
  // Synced data belongs to the account, not this browser.
  for (const s of syncStores) localStorage.removeItem(s.key);
  localStorage.removeItem(SYNC_AT);
  window.location.assign(to);
}

/** Bearer header for this product's /api routes. */
export async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** A failed request, with a message to show and the status it came with. 0 means no answer at all. */
export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Foil could not be reached. Check your internet connection, then try again.', 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const said = (json as { error?: unknown } | null)?.error;
    throw new ApiError(typeof said === 'string' ? said : res.status === 504 ? 'That took too long, so Foil stopped it. Try again in a minute.' : 'Something went wrong on Foil’s side. Try again in a minute.', res.status);
  }
  if (json === null) throw new ApiError('Something went wrong on Foil’s side. Try again in a minute.', 502);
  return json as T;
}

/** Shown when the password is right but the address was never confirmed. */
export const UNCONFIRMED = 'Confirm your email first. We sent you a link when you signed up.';

function friendly(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'That email and password don’t match an account.';
  if (/email not confirmed/i.test(msg)) return UNCONFIRMED;
  if (/rate limit/i.test(msg)) return 'Too many attempts. Wait a minute and try again.';
  if (/password should be at least/i.test(msg)) return 'Use a password of at least 8 characters.';
  return msg;
}

// ── Workspace sync: the persisted zustand stores follow the account across devices ──
interface SyncStore {
  key: string;
  store: { subscribe: (fn: () => void) => () => void; persist: { rehydrate: () => Promise<void> | void } };
  /** Adds work done signed out in this browser to the account's saved work. Both are the stored text. */
  merge?: (saved: string, local: string) => string;
}
const SYNC_AT = `${PRODUCT}-sync-at`;
let syncStores: SyncStore[] = [];
let unsubs: (() => void)[] = [];
let timer: number | undefined;
let lastSent = '';

let onLoaded: ((a: Account, email: string) => void) | null = null;
let onLost: (() => void) | null = null;

/** onReady runs once the account's saved work is in the stores. Never after a failed load, so it can't overwrite saved work: then onFail runs. */
export function configureSync(stores: SyncStore[], onReady?: (a: Account, email: string) => void, onFail?: () => void) {
  syncStores = stores;
  onLoaded = onReady ?? null;
  onLost = onFail ?? null;
}

function collect(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const s of syncStores) {
    const v = localStorage.getItem(s.key);
    if (v) out[s.key] = v;
  }
  return out;
}

async function push() {
  const state = collect();
  const body = JSON.stringify(state);
  if (body === lastSent || !useCloud.getState().account) return;
  try {
    const at = await rpc<string>('saas_ws_put', { p_product: PRODUCT, p_state: state });
    lastSent = body;
    localStorage.setItem(SYNC_AT, at);
  } catch (e) {
    console.warn('workspace sync failed', e);
  }
}

async function flushSync() {
  if (timer) window.clearTimeout(timer);
  timer = undefined;
  await push();
}

function stopSync() {
  unsubs.forEach((u) => u());
  unsubs = [];
}

async function startSync() {
  if (!syncStores.length || unsubs.length) return;
  let ok = false;
  try {
    const remote = await rpc<{ state: Record<string, string>; updatedAt: string } | null>('saas_ws_get', { p_product: PRODUCT });
    const localAt = localStorage.getItem(SYNC_AT);
    if (remote?.state && (!localAt || new Date(remote.updatedAt) > new Date(localAt))) {
      // Never synced here: anything in this browser was made before signing in, so it is added, not replaced.
      let added = false;
      for (const s of syncStores) {
        const saved = remote.state[s.key];
        if (!saved) continue;
        const local = localAt ? null : localStorage.getItem(s.key);
        const next = local && s.merge ? s.merge(saved, local) : saved;
        added ||= next !== saved;
        localStorage.setItem(s.key, next);
      }
      localStorage.setItem(SYNC_AT, remote.updatedAt);
      await Promise.all(syncStores.map((s) => s.store.persist.rehydrate()));
      lastSent = added ? '' : JSON.stringify(collect());
      if (added) await push();
    } else {
      await push();
    }
    ok = true;
  } catch (e) {
    console.warn('workspace load failed', e);
  }
  unsubs = syncStores.map((s) =>
    s.store.subscribe(() => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => void push(), 2500);
    }),
  );
  const { account, session } = useCloud.getState();
  if (ok && account) onLoaded?.(account, session?.user.email ?? '');
  if (!ok) onLost?.();
  window.addEventListener('pagehide', () => void flushSync());
}

/** Metered units used this calendar month (page test runs). */
export async function usageThisMonth(): Promise<number> {
  if (!useCloud.getState().account) return 0;
  return rpc<number>('saas_usage', { p_product: PRODUCT });
}

/** Deletes the page copies and runs of one of your own tests. Until supabase/foil_charge.sql is applied they stay on the server. */
export async function deleteCopies(dealId: string) {
  if (CHARGE && useCloud.getState().account) await rpc<number>('saas_foil_test_delete', { p_deal: dealId });
}
/** Adds one to today's count of addresses entered before signing up. Says nothing about who, or which page. */
export function countAddress() {
  if (CHARGE) void supabase.rpc('saas_foil_address_entered').then(() => undefined, () => undefined);
}

// ── Billing ──
/** Stripe has something to show: a plan that runs, or one that ended. Leaving the checkout alone makes neither. */
export const hasInvoices = (a: Account) => a.hasBilling && (hasSubscription(a) || a.status === 'canceled');
/**
 * True with a running subscription. Opening the checkout and leaving again already makes a billing record,
 * so a trial counts only once Stripe has sent the period it pays for.
 */
export const hasSubscription = (a: Account) => a.status === 'active' || a.status === 'past_due' || (a.status === 'trialing' && !onTrial(a) && !a.trialExpired);

/** Sends the signed-in user to Stripe Checkout for a plan. */
export async function startCheckout(plan: string, billing: 'monthly' | 'annual', from: 'pricing' | 'settings' = 'pricing') {
  const { url } = await api<{ url: string }>('/api/billing/checkout', { plan, billing, from });
  window.location.assign(url);
}

/** Opens the Stripe customer portal: change plan, card, invoices, cancel. */
export async function openPortal() {
  const { url } = await api<{ url: string }>('/api/billing/portal', {});
  window.location.assign(url);
}

/** One-line state of the account for banners and menus. */
export function planSummary(a: Account | null, planName: (id: string) => string): { tone: 'info' | 'warn' | 'ok'; text: string } | null {
  if (!a) return null;
  const name = planName(a.plan);
  if (a.status === 'past_due') return { tone: 'warn', text: `Your last ${name} payment failed. Update your card to keep your plan.` };
  if (a.trialExpired) return { tone: 'warn', text: `Your ${name} trial has ended, so you’re on the free plan. Your work is safe.` };
  if (a.status === 'trialing') {
    const d = daysLeft(a.trialEndsAt);
    if (hasSubscription(a) && a.cancelAtPeriodEnd) return { tone: 'info', text: `You canceled ${name}. It works until ${formatDate(a.currentPeriodEnd ?? '')}, and nothing will be charged.` };
    return { tone: 'info', text: hasSubscription(a) ? `${name} trial: ${d} ${d === 1 ? 'day' : 'days'} left. The first charge is on ${formatDate(a.currentPeriodEnd ?? '')}.` : `${name} trial: ${d} ${d === 1 ? 'day' : 'days'} left. No card on file.` };
  }
  if (a.status === 'canceled') return { tone: 'warn', text: `Your ${name} subscription has ended, so you’re on the free plan.` };
  if (a.status === 'active' && a.cancelAtPeriodEnd) return { tone: 'info', text: `${name} ends on ${formatDate(a.currentPeriodEnd ?? '')}. Renew anytime from billing.` };
  return null;
}
