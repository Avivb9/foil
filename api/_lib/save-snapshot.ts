import { createHash } from 'node:crypto';
import { rpc, secret } from '../_saas.js';
import type { Vendor } from './agent.js';

/** Stores the text of every page, so all runs of a test read the same words. Returns the copy's id. */
export async function saveSnapshot(userId: string, dealId: string, vendors: Vendor[]): Promise<string> {
  const fingerprint = createHash('sha256')
    .update(vendors.flatMap((v) => v.pages.map((p) => p.sha256)).join(''))
    .digest('hex')
    .slice(0, 10);
  const createdAt = new Date().toISOString();
  const id = `${userId.slice(0, 8)}:${dealId}@${createdAt.slice(0, 10)}-${fingerprint}`;
  await rpc('saas_foil_server_save', {
    p_secret: secret(),
    p_kind: 'snapshot',
    p_user: userId,
    p: { id, dealId, payload: { id, dealId, createdAt, vendors } },
  });
  return id;
}

export const pageRows = (vendors: Vendor[]) =>
  vendors.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, status: p.status, chars: p.chars, truncated: p.truncated, error: p.error ?? null })));
