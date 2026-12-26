// POST /api/runs/invite {email} → {link, email, sent}
// Invites one person to the caller's team. The database checks who may invite, and how often.
// The link always comes back, so an invite works before email is set up. Off until FOIL_TEAMS=on.
import { sendMail } from '../_lib/mail.js';
import { caller, fail, json, origin, rpc, teamsOn } from '../_saas.js';

export async function POST(req: Request): Promise<Response> {
  try {
    if (!teamsOn()) return fail('Teams are not switched on.', 501);
    const user = await caller(req);
    if (!user) return fail('Sign in first.', 401);
    const { email } = (await req.json().catch(() => ({}))) as { email?: string };
    const i = await rpc<{ token: string; email: string; team: string; by: string }>('saas_foil_team_invite', { p_email: String(email ?? '').slice(0, 300) }, user.token);
    const link = `${origin(req)}/join/${i.token}`;
    const sent = await sendMail(i.email, `${one(i.by)} invited you to ${one(i.team)} on Foil`, [
      `${one(i.by)} is testing web pages with five AI buyers in Foil, and wants to work on them with you.`,
      `Open this link to join: ${link}`,
      'The link works once, for 7 days, and only for this email address. If you do not know this person, ignore this email.',
    ]).catch((e) => (console.error(e), false));
    return json({ link, email: i.email, sent });
  } catch (e) {
    // The database explains refusals in plain words: "That person is already in your team."
    const said = /database \S+ 400: .*"message":"((?:[^"\\]|\\.)*)"/.exec((e as Error).message)?.[1];
    if (said) return fail(JSON.parse(`"${said}"`) as string, 400);
    console.error(e);
    return fail('Foil could not make the invite. Try again in a minute.', 503);
  }
}

/** A name on one line, so it cannot add lines of its own to the email. */
const one = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 60);
