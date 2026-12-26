// POST /api/billing/{checkout|portal|webhook}. One function so the deployment
// stays inside the Hobby plan's function limit; handlers live in api/_routes.
import { POST as checkout } from '../_routes/billing-checkout.js';
import { POST as portal } from '../_routes/billing-portal.js';
import { POST as webhook } from '../_routes/billing-webhook.js';

const ROUTES: Record<string, (req: Request) => Promise<Response>> = { checkout, portal, webhook };

export async function POST(req: Request): Promise<Response> {
  const action = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
  const handler = Object.hasOwn(ROUTES, action) ? ROUTES[action] : undefined;
  return handler ? handler(req) : Response.json({ error: 'Not found' }, { status: 404 });
}
