import { ArrowRight, CheckCircle2, Loader2, MailCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { firstStop, safeNext } from '../logic/firstPage';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { cx } from '../components/ui';
import { planById } from '../data/pricing';
import { UNCONFIRMED, refreshAccount, resendConfirmation, sendReset, setPassword, signIn, useCloud } from '../lib/cloud';

function Shell({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Foil`;
  }, [title]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-ember-900 p-6">
      <div className="w-full max-w-[400px]">
        <Link to="/" aria-label="Foil home" className="mb-8 inline-block">
          <Logo dark />
        </Link>
        <div className="border-t-[6px] border-canary-300 bg-white p-7 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

function Submit({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="press mt-6 inline-flex h-11 w-full items-center justify-center gap-2 bg-canary-300 font-display text-[21px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300 disabled:opacity-70"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

function Err({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <p role="alert" className="mt-4 rounded-[2px] bg-red-50 px-3 py-2.5 text-[13.5px] text-red-700">
      {msg}
    </p>
  );
}

export default function SignIn() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'), '/deals');
  const session = useCloud((s) => s.session);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'reset' | 'sent' | 'resent'>('signin');

  useEffect(() => {
    if (session && mode === 'signin') nav(next, { replace: true });
  }, [session, mode, nav, next]);

  const resend = async () => {
    setErr(null);
    setBusy(true);
    try {
      await resendConfirmation(email);
      setMode('resent');
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'The email could not be sent. Try again in a minute.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!email.includes('@')) return setErr('Enter the email you signed up with.');
    setBusy(true);
    try {
      if (mode === 'reset') {
        await sendReset(email);
        setMode('sent');
      } else {
        if (!pw) throw new Error('Enter your password.');
        await signIn(email, pw);
      }
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'sent' || mode === 'resent') {
    return (
      <Shell title="Check your email">
        <MailCheck className="h-7 w-7 text-ember-700" aria-hidden />
        <h1 className="display mt-3 text-[26px] font-bold text-ember-900">Check your email</h1>
        <p className="mt-2 text-[14.5px] leading-relaxed text-sand-700">{mode === 'sent' ? `If ${email} has an account, a link to set a new password is on its way.` : `A new link is on its way to ${email}. Open it to confirm your address, then sign in.`}</p>
        <button onClick={() => setMode('signin')} className="mt-6 text-[14px] font-semibold text-ember-700 underline underline-offset-4">
          Back to sign in
        </button>
      </Shell>
    );
  }

  return (
    <Shell title={mode === 'reset' ? 'Reset your password' : 'Sign in'}>
      <h1 className="display text-[26px] font-bold text-ember-900">{mode === 'reset' ? 'Reset your password' : 'Sign in to Foil'}</h1>
      <p className="mt-1.5 text-[14.5px] text-sand-600">{mode === 'reset' ? 'We’ll email you a link to choose a new one.' : 'Your page tests are where you left them.'}</p>
      <form onSubmit={submit} noValidate className="mt-7 space-y-4">
        <div>
          <label htmlFor="si-email" className="label">Email</label>
          <input id="si-email" type="email" autoComplete="email" autoFocus className="input mt-1.5 h-11 text-[15px]" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode === 'signin' && (
          <div>
            <div className="flex items-baseline justify-between">
              <label htmlFor="si-pw" className="label">Password</label>
              <button type="button" onClick={() => setMode('reset')} className="-my-3 py-3 pl-4 text-[13px] text-ember-700 underline underline-offset-4">
                Forgot it?
              </button>
            </div>
            <input id="si-pw" type="password" autoComplete="current-password" className="input mt-1.5 h-11 text-[15px]" value={pw} onChange={(e) => setPw(e.target.value)} />
          </div>
        )}
        <Err msg={err} />
        {err === UNCONFIRMED && (
          <button type="button" disabled={busy} onClick={() => void resend()} className="mt-3 text-[14px] font-semibold text-ember-700 underline underline-offset-4">
            Send the link again
          </button>
        )}
        <Submit busy={busy}>
          {mode === 'reset' ? 'Send reset link' : 'Sign in'} <ArrowRight className="h-4 w-4" />
        </Submit>
      </form>
      <p className="mt-5 text-center text-[13.5px] text-sand-600">
        {mode === 'reset' ? (
          <button onClick={() => setMode('signin')} className="font-semibold text-ember-700 underline underline-offset-4">Back to sign in</button>
        ) : (
          <>
            New to Foil? <Link to="/start?plan=pmm" className="font-semibold text-ember-700 underline underline-offset-4">Start a free trial</Link>
          </>
        )}
      </p>
    </Shell>
  );
}

/** Where email-confirmation and password-reset links land. */
export function AuthCallback() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const reset = params.get('reset') === '1';
  const { session, account, needsProfile, ready } = useCloud();
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Only the fact that it failed is used. The words in the address could be anyone's.
  const refused = params.has('error') || params.has('error_description');
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setWaited(true), 6000);
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (reset || !ready || !session) return;
    if (account) nav(safeNext(params.get('next'), firstStop()), { replace: true });
    else if (needsProfile) nav('/start', { replace: true });
  }, [reset, ready, session, account, needsProfile, nav, params]);

  if (reset && session) {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      setErr(null);
      if (pw.length < 8) return setErr('Use at least 8 characters.');
      setBusy(true);
      try {
        await setPassword(pw);
        nav('/deals', { replace: true });
      } catch (x) {
        setErr(x instanceof Error ? x.message : 'Could not save the password.');
      } finally {
        setBusy(false);
      }
    };
    return (
      <Shell title="Choose a new password">
        <h1 className="display text-[26px] font-bold text-ember-900">Choose a new password</h1>
        <form onSubmit={submit} noValidate className="mt-6">
          <label htmlFor="np" className="label">New password</label>
          <input id="np" type="password" autoComplete="new-password" autoFocus className="input mt-1.5 h-11 text-[15px]" value={pw} onChange={(e) => setPw(e.target.value)} />
          <Err msg={err} />
          <Submit busy={busy}>Save and continue</Submit>
        </form>
      </Shell>
    );
  }

  return (
    <Shell title="Signing you in">
      {waited && session ? (
        <>
          <h1 className="display text-[24px] font-bold text-ember-900">Your account did not load</h1>
          <p className="mt-2 text-[14.5px] text-sand-700">You are signed in, but Foil could not reach your account. Your saved work is not affected.</p>
          <button onClick={() => window.location.assign(`/auth/callback?next=${encodeURIComponent(safeNext(params.get('next'), firstStop()))}`)} className="mt-5 font-semibold text-ember-700 underline underline-offset-4">Try again</button>
        </>
      ) : !session && (refused || waited) ? (
        <>
          <h1 className="display text-[24px] font-bold text-ember-900">That link didn’t work</h1>
          <p className="mt-2 text-[14.5px] text-sand-700">It may have expired, been used already, or been opened in another browser. If you have a password, try signing in. Foil can send a new link from there.</p>
          <Link to="/signin" className="mt-5 inline-block font-semibold text-ember-700 underline underline-offset-4">Go to sign in</Link>
        </>
      ) : (
        <h1 role="status" className="flex items-center gap-2 text-[14.5px] text-sand-700">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Signing you in…
        </h1>
      )}
    </Shell>
  );
}

/** Stripe returns here after checkout; the webhook may arrive a moment later. */
export function BillingDone() {
  const account = useCloud((s) => s.account);
  const ready = useCloud((s) => s.ready);
  const session = useCloud((s) => s.session);
  const [tries, setTries] = useState(0);
  const settled = !!account && account.hasBilling && (account.status === 'active' || (account.status === 'trialing' && !account.trialExpired));
  useEffect(() => {
    if (!ready || !session || settled || tries > 10) return;
    const t = window.setTimeout(() => void refreshAccount().finally(() => setTries((n) => n + 1)), 1500);
    return () => window.clearTimeout(t);
  }, [ready, session, settled, tries]);
  const plan = planById(account?.plan);
  return (
    <Shell title="Subscription">
      {settled ? (
        <>
          <CheckCircle2 className="h-7 w-7 text-emerald-600" aria-hidden />
          <h1 className="display mt-3 text-[26px] font-bold text-ember-900">You’re on {plan?.name ?? 'your new plan'}</h1>
          <p className="mt-2 text-[14.5px] leading-relaxed text-sand-700">
            {account!.status === 'trialing'
              ? `Your trial carries on until ${new Date(account!.trialEndsAt!).toLocaleDateString()}. The first charge comes after that.`
              : 'Thanks. Your invoices are in billing settings.'}
          </p>
          <Link to="/deals" className={cx('press mt-6 inline-flex h-11 items-center gap-2 bg-canary-300 px-6 font-display text-[19px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300')}>
            Back to your page tests <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      ) : ready && !session ? (
        <>
          <h1 className="display text-[24px] font-bold text-ember-900">Sign in to see your plan</h1>
          <p className="mt-2 text-[14.5px] text-sand-700">Foil shows a subscription only to the person who owns it.</p>
          <Link to="/signin?next=/settings/billing" className="mt-5 inline-block font-semibold text-ember-700 underline underline-offset-4">Go to sign in</Link>
        </>
      ) : tries > 10 ? (
        <>
          <h1 className="display text-[24px] font-bold text-ember-900">Your new plan is not showing yet</h1>
          <p className="mt-2 text-[14.5px] text-sand-700">If you just paid, it can take a few minutes to arrive. There is no need to pay again. Check billing settings in a moment.</p>
          <Link to="/settings/billing" className="mt-5 inline-block font-semibold text-ember-700 underline underline-offset-4">Open billing</Link>
        </>
      ) : (
        <h1 role="status" className="flex items-center gap-2 text-[14.5px] text-sand-700">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Confirming your subscription…
        </h1>
      )}
    </Shell>
  );
}
