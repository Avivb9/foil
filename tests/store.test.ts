import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'foil-workspace-v1';
const saved = new Map<string, string>();
const storage = {
  getItem: (k: string) => saved.get(k) ?? null,
  setItem: (k: string, v: string) => void saved.set(k, v),
  removeItem: (k: string) => void saved.delete(k),
};

/** Load the store as a fresh page load would, with this saved state in the browser. */
async function load(old?: { state: unknown; version: number }) {
  vi.resetModules();
  saved.clear();
  if (old) saved.set(KEY, JSON.stringify(old));
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { localStorage: storage });
  return (await import('../src/store/app')).useApp;
}

const profile = { name: 'Ada', title: '', email: 'ada@example.com', timezone: '' };

describe('workspace', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('shows labelled examples to a signed-out visitor, and no made-up alerts', async () => {
    const s = (await load()).getState();
    expect(s.spars.length).toBeGreaterThan(0);
    expect(s.spars.every((x) => x.owner === 'Example')).toBe(true);
    expect(s.reports.every((r) => r.createdBy === 'Example')).toBe(true);
    expect(s.notifications).toEqual([]);
  });

  it('gives a new account an empty workspace', async () => {
    const store = await load();
    store.getState().adoptAccount(profile);
    expect(store.getState().spars).toEqual([]);
    expect(store.getState().reports).toEqual([]);
    expect(store.getState().notifications).toEqual([]);
    expect(store.getState().profile.email).toBe('ada@example.com');
  });

  it('keeps work the visitor did before signing up', async () => {
    const store = await load();
    const id = store.getState().createSpar({ company: 'Acme' });
    store.getState().adoptAccount(profile);
    expect(store.getState().spars.map((x) => x.id)).toEqual([id]);
  });

  it('cleans invented people and alerts out of older saved data, and keeps real work', async () => {
    const mine = { ...(await load()).getState().spars[0], id: 'mine', company: 'Mine', owner: 'Ada' };
    const store = await load({
      version: 1,
      state: {
        spars: [mine],
        reports: [],
        profile: { name: 'Someone', title: 'PMM', email: 'aviv@northbeam.io', timezone: 'X' },
        workspaceName: 'Northbeam',
        members: [{ id: 'm1', name: 'Invented' }],
        notifications: [{ id: 'n1', title: 'Invented' }, { id: 'real', title: 'Real' }],
        notificationPrefs: { dealbreakers: false },
      },
    });
    const s = store.getState();
    expect(s.spars.map((x) => x.id)).toEqual(['mine']);
    expect(s.profile.email).toBe('');
    expect(s.workspaceName).toBe('');
    expect(s.notifications.map((n) => n.id)).toEqual(['real']);
    expect(s.notifyDealbreakers).toBe(false);
    expect('members' in s).toBe(false);
  });
});

describe('signing in with work already in this browser', () => {
  beforeEach(() => vi.unstubAllGlobals());
  const state = () => saved.get(KEY)!;

  it('adds the visitor’s own checks to the account’s, once, and leaves the examples behind', async () => {
    let store = await load();
    store.getState().adoptAccount(profile);
    const old = store.getState().createSpar({ company: 'Old' });
    const account = state();
    store = await load();
    const mine = store.getState().createSpar({ company: 'New' });
    const { mergeWorkspace } = await import('../src/store/app');
    const merged = mergeWorkspace(account, state());
    const out = JSON.parse(merged).state;
    expect(out.spars.map((x: { id: string }) => x.id)).toEqual([mine, old]);
    expect(out.spars[0].owner).toBe('Ada');
    expect(out.reports).toEqual([]);
    expect(out.profile.email).toBe('ada@example.com');
    expect(mergeWorkspace(merged, state())).toBe(merged);
    expect(mergeWorkspace(account, 'broken')).toBe(account);
  });
  it('does the same for page tests', async () => {
    await load();
    const { mergeDeals } = await import('../src/store/deals');
    const t = (...ids: string[]) => JSON.stringify({ state: { drafts: ids.map((id) => ({ id })) }, version: 0 });
    expect(JSON.parse(mergeDeals(t('a'), t('b', 'a'))).state.drafts.map((d: { id: string }) => d.id)).toEqual(['b', 'a']);
    expect(mergeDeals(t('a'), t('a'))).toBe(t('a'));
    expect(mergeDeals(t('a'), 'broken')).toBe(t('a'));
  });
});
