import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vendor } from '../api/_lib/agent';
import { fingerprint } from '../api/_lib/save-snapshot';
import { decodeHtml, isPrivateIp, snapshotPage } from '../api/_lib/snapshot';
import { POST } from '../api/_routes/runs-freeze';

const dns = vi.hoisted(() => ({ map: {} as Record<string, string[]> }));
vi.mock('node:dns/promises', () => ({
  lookup: async (h: string) => {
    if (h === 'missing.com') throw new Error('ENOTFOUND');
    return (dns.map[h] ?? ['93.184.216.34']).map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));
  },
}));

const words = 'Acme pricing starts at $10. '.repeat(30);
const page = (body = words, init: ResponseInit = {}) => new Response(`<html><body><p>${body}</p></body></html>`, { headers: { 'content-type': 'text/html' }, ...init });

afterEach(() => {
  dns.map = {};
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('reading a page', () => {
  const serve = (pages: Record<string, () => Response>) => {
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (u: string | URL) => {
      seen.push(String(u));
      const hit = pages[String(u)];
      if (!hit) throw new TypeError('fetch failed');
      return hit();
    });
    return seen;
  };

  it('knows which addresses are not on the public web', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:a9fe:a9fe', 'nonsense']) expect(isPrivateIp(ip), ip).toBe(true);
    for (const ip of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '2606:4700::1111']) expect(isPrivateIp(ip), ip).toBe(false);
  });
  it('never opens a private address, even through a public name or a redirect', async () => {
    dns.map = { 'inside.example.com': ['93.184.216.34', '10.0.0.5'] };
    const seen = serve({ 'https://acme.com/': () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } }) });
    for (const u of ['http://127.0.0.1/', 'http://[::1]/', 'http://localhost/', 'https://db.internal/', 'https://acme.com:8443/', 'https://me:pw@acme.com/', 'file:///etc/passwd', 'https://inside.example.com/', 'https://acme.com/']) {
      const p = await snapshotPage(u);
      expect([p.text, p.error], u).toEqual(['', 'It is not a public web address.']);
    }
    expect(seen).toEqual(['https://acme.com/']);
  });
  it('follows a normal redirect, and stops a loop', async () => {
    serve({
      'https://acme.com/a': () => new Response(null, { status: 301, headers: { location: '/b' } }),
      'https://acme.com/b': () => page(),
      'https://acme.com/loop': () => new Response(null, { status: 302, headers: { location: '/loop' } }),
    });
    expect((await snapshotPage('https://acme.com/a')).text).toContain('Acme pricing starts');
    expect((await snapshotPage('https://acme.com/loop')).error).toMatch(/keeps redirecting/);
  });
  it('drops the words of an error page and refuses files, with a reason', async () => {
    serve({
      'https://acme.com/404': () => page(words, { status: 404 }),
      'https://acme.com/403': () => page(words, { status: 403 }),
      'https://acme.com/pdf': () => new Response('%PDF', { headers: { 'content-type': 'application/pdf' } }),
    });
    expect(await snapshotPage('https://acme.com/404')).toMatchObject({ text: '', chars: 0, error: expect.stringMatching(/does not exist/) });
    expect(await snapshotPage('https://acme.com/403')).toMatchObject({ text: '', error: expect.stringMatching(/does not let Foil/) });
    expect(await snapshotPage('https://acme.com/pdf')).toMatchObject({ text: '', error: expect.stringMatching(/a file/) });
    expect((await snapshotPage('https://missing.com/')).error).toMatch(/does not exist/);
    expect((await snapshotPage('https://acme.com/down')).error).toMatch(/did not answer/);
  });
  it('stops downloading a huge page', async () => {
    let sent = 0;
    const chunk = new TextEncoder().encode('word '.repeat(20_000));
    serve({ 'https://acme.com/big': () => new Response(new ReadableStream({ pull: (c) => (sent++, c.enqueue(chunk)) }), { headers: { 'content-type': 'text/html' } }) });
    const p = await snapshotPage('https://acme.com/big');
    expect(p.truncated).toBe(true);
    expect(sent).toBeLessThan(40);
  });
  it('reads the character set the page declares', () => {
    const bytes = Uint8Array.from([0x63, 0x61, 0x66, 0xe9]);
    expect(decodeHtml(bytes, 'text/html; charset=iso-8859-1')).toBe('café');
    expect(decodeHtml(new TextEncoder().encode('café €5'), 'text/html')).toBe('café €5');
    expect(decodeHtml(new TextEncoder().encode('ok'), 'text/html; charset=nonsense')).toBe('ok');
  });
});

describe('POST /api/runs/freeze', () => {
  let words: Record<string, string>;
  let store: Record<string, { vendors: Vendor[] }>;
  const post = async (body: object) => {
    const res = await POST(new Request('https://foil.test/x', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ dealId: 'd-1', vendors: [{ name: 'Acme', url: 'https://acme.com/' }, { name: 'Bolt', url: 'https://bolt.com/' }], ...body }) }));
    return { status: res.status, ...(await res.json()) };
  };
  beforeEach(() => {
    words = { 'https://acme.com/': 'Acme pricing starts at $10. '.repeat(30), 'https://bolt.com/': 'Bolt is a tool. '.repeat(30) };
    store = {};
    vi.stubEnv('SAAS_SERVER_SECRET', 'x'.repeat(40));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const u = String(input);
      if (u.includes('/auth/v1/user')) return Response.json({ id: 'user-1234567', email: null });
      const fn = /\/rpc\/(\w+)/.exec(u)?.[1];
      if (!fn) return u in words ? page(words[u]) : page('Not found', { status: 404 });
      const a = JSON.parse(String(init?.body));
      if (fn === 'saas_server_account') return Response.json({ effective: 'pmm' });
      if (fn === 'saas_foil_server_snapshot') return Response.json(store[a.p_id] ?? null);
      if (fn === 'saas_foil_server_save') store[a.p.id] = a.p.payload;
      return Response.json({ id: 1 });
    });
  });

  it('keeps the same copy when nothing changed, and makes a new one when a word or a name did', async () => {
    const first = await post({});
    expect(first).toMatchObject({ status: 200, changed: true });
    expect(await post({ previousId: first.snapshotId })).toMatchObject({ changed: false, snapshotId: first.snapshotId });
    expect(Object.keys(store)).toHaveLength(1);
    words['https://acme.com/'] += 'Now with a spending cap.';
    expect(await post({ previousId: first.snapshotId })).toMatchObject({ changed: true });
    const v = store[first.snapshotId].vendors;
    expect(fingerprint([{ ...v[0], name: 'Acme Two' }, v[1]])).not.toBe(fingerprint(v));
  });
  it('never looks up a copy that belongs to someone else', async () => {
    const first = await post({});
    store[`other-us:d-1@x`] = store[first.snapshotId];
    expect((await post({ previousId: 'other-us:d-1@x' })).snapshotId).toMatch(/^user-123:d-1@/);
  });
  it('saves nothing when your own page cannot be read, and says why', async () => {
    delete words['https://acme.com/'];
    const r = await post({});
    expect(r.status).toBe(422);
    expect(r.error).toMatch(/could not read your page.*does not exist/);
    expect(store).toEqual({});
  });
  it('carries on when only a competitor cannot be read, and reports it', async () => {
    delete words['https://bolt.com/'];
    const r = await post({});
    expect(r.status).toBe(200);
    expect(r.pages[1]).toMatchObject({ vendor: 'Bolt', chars: 0, error: expect.stringMatching(/does not exist/) });
  });
});
