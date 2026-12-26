// POST /api/runs/{draft|freeze|run|suggest|edit|statement|start|step|invite}. One function so the deployment
// stays inside the Hobby plan's function limit; handlers live in api/_routes.
import { POST as draft } from '../_routes/runs-draft.js';
import { POST as edit } from '../_routes/runs-edit.js';
import { POST as freeze } from '../_routes/runs-freeze.js';
import { POST as invite } from '../_routes/runs-invite.js';
import { POST as run } from '../_routes/runs-run.js';
import { POST as start } from '../_routes/runs-start.js';
import { POST as statement } from '../_routes/runs-statement.js';
import { POST as step } from '../_routes/runs-step.js';
import { POST as suggest } from '../_routes/runs-suggest.js';

export const config = { maxDuration: 120 };

const ROUTES: Record<string, (req: Request) => Promise<Response>> = { run, freeze, draft, suggest, edit, statement, start, step, invite };

export async function POST(req: Request): Promise<Response> {
  const action = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
  const handler = Object.hasOwn(ROUTES, action) ? ROUTES[action] : undefined;
  return handler ? handler(req) : Response.json({ error: 'Not found' }, { status: 404 });
}
