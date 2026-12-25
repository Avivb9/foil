import { createHash } from 'node:crypto';
import { rpc, secret } from '../_saas.js';
import type { Vendor } from './agent.js';

/** Changes when a vendor's name, a page address or any word on a page changes. */
export const fingerprint = (vendors: Vendor[]) =>
  createHash('sha256')
    .update(JSON.stringify(vendors.map((v) => [v.name, v.pages.map((p) => [p.url, p.sha256])])))
    .digest('hex')
    .slice(0, 10);

/**
 * Stores the text of every page, so all runs of a test read the same words. Returns the copy's id.
 * When nothing changed since the previous copy, that copy is kept, and so are its runs.
 */
export async function saveSnapshot(userId: string, dealId: string, vendors: Vendor[], previousId?: string): Promise<{ id: string; changed: boolean }> {
  const mark = fingerprint(vendors);
  if (previousId?.startsWith(`${userId.slice(0, 8)}:${dealId}@`)) {
    const before = await rpc<{ vendors?: Vendor[] } | null>('saas_foil_server_snapshot', { p_secret: secret(), p_user: userId, p_id: previousId });
    if (before?.vendors && fingerprint(before.vendors) === mark) return { id: previousId, changed: false };
  }
  const createdAt = new Date().toISOString();
  // The time is part of the id: a page put back to its old words is still a newer copy.
  const id = `${userId.slice(0, 8)}:${dealId}@${createdAt.slice(0, 19).replace(/:/g, '')}-${mark}`;
  await rpc('saas_foil_server_save', {
    p_secret: secret(),
    p_kind: 'snapshot',
    p_user: userId,
    p: { id, dealId, payload: { id, dealId, createdAt, vendors } },
  });
  return { id, changed: true };
}

export const pageRows = (vendors: Vendor[]) =>
  vendors.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, status: p.status, chars: p.chars, truncated: p.truncated, error: p.error ?? null })));
