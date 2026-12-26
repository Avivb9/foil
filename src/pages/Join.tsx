import { Loader2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { cx } from '../components/ui';
import { signOut, useCloud } from '../lib/cloud';
import { joinTeam, lookAtInvite, useTeam, useTeamReady, type InviteLook } from '../lib/team';
import { TEAMS } from '../logic/flags';
import { clearInvite, isInvite, saveInvite } from '../logic/team';
import { useOnboarding } from '../store/onboarding';
import { toast } from '../store/ui';
import { Shell } from './Auth';

const H = 'display text-[26px] font-bold leading-tight text-ember-900 [overflow-wrap:anywhere]';
const P = 'mt-2 text-[15px] leading-relaxed text-sand-700 [overflow-wrap:anywhere]';
const GO = 'press mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 bg-canary-300 px-5 py-2 text-center font-display text-[21px] font-bold leading-tight text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300 disabled:opacity-70';
const MORE = 'mt-4 inline-block py-1.5 font-semibold text-ember-700 underline underline-offset-4';

/** Where an invite link lands. It says who invited you to what, then lets you in. */
export default function Join() {
  const { token } = useParams();
  const nav = useNavigate();
  const { ready, session, account, needsProfile } = useCloud();
  const teamReady = useTeamReady();
  const team = useTeam((s) => s.team);
  const [look, setLook] = useState<InviteLook | null | undefined>(undefined);
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const valid = TEAMS && isInvite(token);
  const user = session?.user.id;

  // Who is looking changes the answer: the same link is "yours" only when signed in with the invited address.
  useEffect(() => {
    if (!valid || !ready) return;
    let on = true;
    setLost(false);
    lookAtInvite(token).then((l) => on && setLook(l), () => on && setLost(true));
    return () => { on = false; };
  }, [valid, token, ready, user, tries]);

  // Signing up can take an email and a new tab. The invite is kept until then, and dropped once it cannot be used.
  const usable = look?.open && !look.member;
  useEffect(() => {
    if (look === undefined || !valid) return;
    if (usable) saveInvite(token);
    else clearInvite();
  }, [look, usable, valid, token]);
  useEffect(() => {
    if (session && needsProfile && usable) nav('/start', { replace: true });
  }, [session, needsProfile, usable, nav]);

  const join = async () => {
    setBusy(true);
    setErr(null);
    try {
      await joinTeam(token!);
      // The tests of the team are waiting, so the welcome has nothing to add.
      useOnboarding.getState().setWelcomed(true);
      toast({ tone: 'success', title: `You are in ${look!.team}`, body: 'The shared page tests are in your list.' });
      nav('/deals', { replace: true });
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  const page = (title: string, children: ReactNode) => <Shell title={title}>{children}</Shell>;
  const home = account ? <Link to="/deals" className={MORE}>Open your page tests</Link> : <Link to="/" className={MORE}>See what Foil does</Link>;

  if (!valid || look === null)
    return page('Invite', <><h1 className={H}>This invite link does not work</h1><p className={P}>Check that you copied all of it. If you did, ask the person who sent it for a new one.</p>{home}</>);
  if (lost)
    return page('Invite', <><h1 className={H}>Foil could not check this invite</h1><p className={P}>Nothing is lost, and the link still works. Try again in a moment.</p><button type="button" className={MORE} onClick={() => setTries((n) => n + 1)}>Try again</button></>);
  if (look === undefined || (session && !needsProfile && !teamReady))
    return page('Invite', <h1 role="status" className="flex items-center gap-2 text-[15px] text-sand-700"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Checking your invite…</h1>);
  if (look.member)
    return page(look.team, <><h1 className={H}>You are in {look.team}</h1><p className={P}>The shared page tests are in your list.</p><Link to="/deals" className={GO}>Open the page tests</Link></>);
  if (!look.open)
    return page('Invite', <><h1 className={H}>This invite has ended</h1><p className={P}>An invite to {look.team} works once, for 7 days. Ask {look.by} for a new one.</p>{home}</>);

  const intro = (
    <>
      <h1 className={H}>{look.by} invited you to {look.team}</h1>
      <p className={P}>In Foil, five AI buyers read a web page and say who would say no, and why. You would work on the same page tests as {look.by}. You do not need a paid plan.</p>
    </>
  );
  if (!session)
    return page(`Join ${look.team}`, (
      <>
        {intro}
        <p className={P}>The invite is for <b className="font-semibold text-sand-900">{look.email}</b>. Use that address.</p>
        <Link to="/start?plan=free" className={GO}>Create a free account</Link>
        <p className="mt-4 text-center text-[15px] text-sand-700">Have an account? <Link to={`/signin?next=/join/${token}`} className="inline-block py-1.5 font-semibold text-ember-700 underline underline-offset-4">Sign in</Link></p>
      </>
    ));
  if (!look.mine)
    return page(`Join ${look.team}`, (
      <>
        <h1 className={H}>This invite is for another address</h1>
        <p className={P}>{look.by} invited <b className="font-semibold text-sand-900">{look.email}</b> to {look.team}. You are signed in as <b className="font-semibold text-sand-900">{session.user.email}</b>.</p>
        <p className={P}>Sign out and open the link again with the invited address, or ask {look.by} to invite this one.</p>
        <button type="button" className={cx(GO, '!mt-6')} onClick={() => void signOut(`/join/${token}`)}>Sign out</button>
        <div className="text-center">{home}</div>
      </>
    ));
  if (team)
    return page(`Join ${look.team}`, (
      <>
        <h1 className={H}>You are already in {team.name}</h1>
        <p className={P}>One person can be in one team at a time. To join {look.team}, {team.me === team.owner ? 'close' : 'leave'} {team.name} first, then open this link again.</p>
        <Link to="/settings/team" className={GO}>Open team settings</Link>
        <div className="text-center">{home}</div>
      </>
    ));
  return page(`Join ${look.team}`, (
    <>
      {intro}
      <p className={P}>Everyone in the team sees your name and email. The team shares one set of buyers. Your own buyers are kept, and come back if you leave. Your private tests stay private.</p>
      {err && <p role="alert" className="mt-4 rounded-[2px] bg-red-50 px-3 py-2.5 text-[14px] text-red-700">{err}</p>}
      <button type="button" className={GO} disabled={busy} onClick={() => void join()}>{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Join {look.team}</button>
      <div className="text-center"><Link to="/deals" onClick={clearInvite} className={MORE}>Not now</Link></div>
    </>
  ));
}
