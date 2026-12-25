// POST /api/runs/{run|freeze|draft}. One function so the deployment stays inside the
// Hobby plan's function limit; handlers live in api/_routes.
import { POST as draft } from '../_routes/runs-draft.js';
import { POST as freeze } from '../_routes/runs-freeze.js';
import { POST as run } from '../_routes/runs-run.js';

export const config = { maxDuration: 120 };

const ROUTES: Record<string, (req: Request) => Promise<Response>> = { run, freeze, draft };

export async function POST(req: Request): Promise<Response> {
  const action = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
  const handler = ROUTES[action];
  return handler ? handler(req) : Response.json({ error: 'Not found' }, { status: 404 });
}
