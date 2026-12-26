import { ArrowRight, Loader2, MailCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { cx } from '../components/ui';
import { TRIAL_DAYS, planById } from '../data/pricing';
import { useApp } from '../store/app';
import { useOnboarding } from '../store/onboarding';
import { useUI } from '../store/ui';
import { firstStop, readFirstPage, shortPage } from '../logic/firstPage';
import { TEAMS } from '../logic/flags';
import { readInvite } from '../logic/team';
import { resendConfirmation, signOut, signUp, startAccount, useCloud } from '../lib/cloud';

const ROLES = ['Product marketing', 'Founder', 'Marketing lead', 'Sales or solutions', 'Product', 'Other'];
const FOCUS = [
  { id: 'blocker', t: 'Find who says no to our pages', d: 'Have five AI buyers read your pricing and product pages.' },
  { id: 'launch', t: 'Test a launch page', d: 'See who it stops once it is live.' },
  { id: 'positioning', t: 'Sharpen our positioning', d: 'Start with a positioning check.' },
];

export default function Start() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const asked = planById(params.get('plan')) ?? planById('free')!;
  // A plan that is not on sale yet starts on Solo instead.
  const plan = asked.price === null ? planById('pmm')! : asked;
  const isTrial = !!plan.trial;
  useEffect(() => {
    document.title = 'Create your account | Foil';
  }, [isTrial, plan.name]);
  const setSignup = useOnboarding((s) => s.setSignup);
  const setWelcomed = useOnboarding((s) => s.setWelcomed);
  const setProfile = useApp((s) => s.setProfile);
  const profile = useApp((s) => s.profile);
  const openIntro = useUI((s) => s.openIntro);
  const [invited] = useState(() => TEAMS && !!readInvite());
  // Someone with an invite joins the team first. A page they typed earlier waits.
  const [page] = useState(() => (invited ? null : readFirstPage()));
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState(ROLES[0]);
  const [focus, setFocus] = useState(FOCUS[0].id);
  const [err, setErr] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [fieldErr, setFieldErr] = useState<{ email?: string; pw?: string }>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resent, setResent] = useState<'no' | 'sending' | 'sent' | 'failed'>('no');
  const sendAgain = async () => {
    setResent('sending');
    setResent(await resendConfirmation(sentTo!).then(() => 'sent' as const, () => 'failed' as const));
  };
  const { session, account, needsProfile } = useCloud();
  useEffect(() => {
    if (session && account) nav(focus === 'positioning' && !readFirstPage() ? '/positioning/new' : firstStop(), { replace: true });
  }, [session, account, nav, focus]);
  const profileOnly = !!session && needsProfile;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const fe: { email?: string; pw?: string } = {};
    if (!profileOnly && !/^\S+@\S+\.\S+$/.test(email)) fe.email = 'Enter your email. We send a confirmation link there.';
    if (!profileOnly && pw.length < 8) fe.pw = 'Use at least 8 characters.';
    setFieldErr(fe);
    if (name.trim().length < 2) setErr('Enter your name.');
    if (name.trim().length < 2 || fe.email || fe.pw) return;
    const prof = { name: name.trim(), company: company.trim(), role, meta: { focus } };
    setBusy(true);
    try {
      if (profileOnly) await startAccount(plan.id, prof);
      else {
        const { needsConfirmation } = await signUp({ email, password: pw, plan: plan.id, profile: prof });
        if (needsConfirmation) {
          setSentTo(email.trim());
          return;
        }
      }
      setSignup({ name: name.trim(), company: company.trim(), role, focus, plan: plan.id, startedAt: new Date().toISOString() });
      setProfile({ ...profile, name: name.trim(), title: role, email: session?.user.email ?? email.trim() });
      // A page is waiting to be tested: go straight to it, without the welcome on top.
      setWelcomed(!!page || invited);
      if (!page && !invited) openIntro();
      nav(!page && focus === 'positioning' ? '/positioning/new' : firstStop());
    } catch (x) {
      setFormErr(x instanceof Error ? x.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-[#f6f7fa] lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="hidden flex-col justify-between border-r-[6px] border-canary-300 bg-ember-900 p-12 text-white lg:flex">
        <Link to="/" aria-label="Foil home">
          <Logo dark />
        </Link>
        <div className="max-w-md">
          <p className="text-balance font-display text-[60px] font-extrabold leading-[0.96]">{invited ? 'Your team is waiting.' : 'Let’s test your first page.'}</p>
          <p className="mt-4 text-[16px] leading-relaxed text-ember-100">
            {invited
              ? 'Create your account, then accept the invite. You and your team work on the same page tests.'
              : 'Give Foil a page address. Five AI buyers read it and tell you who says no, why, and which words stopped them.'}
          </p>
        </div>
        <div className="max-w-md border-y border-ember-600 py-4">
          <p className="text-[13.5px] text-ember-200">Your plan</p>
          <p className="mt-1 font-display text-[26px] font-bold text-canary-200">
            {plan.name}
            {isTrial ? ` · ${TRIAL_DAYS}-day trial` : ''}
          </p>
          <p className="mt-1 text-[13.5px] text-ember-100">
            {isTrial ? `Then $${plan.price} ${plan.unit}, only if you add a card. Nothing is charged automatically.` : 'Free for as long as you like.'}
          </p>
        </div>
        <p className="text-[13px] text-ember-200">Your work is saved to your account, so you can open it in any browser.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        {sentTo ? (
          <div className="w-full max-w-md" role="status">
            <MailCheck className="h-8 w-8 text-ember-700" aria-hidden />
            <h1 className="mt-3 font-display text-[36px] font-extrabold leading-tight text-ember-900">Check your inbox</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-sand-700">
              We sent a confirmation link to <b className="text-sand-900">{sentTo}</b>. {invited ? 'Open the link in this browser. Then you can accept the invite.' : page ? 'Open the link in this browser. Your page test is waiting.' : 'Open the link in this browser to finish.'}
            </p>
            <p className="mt-6 text-[13.5px] text-sand-600">
              Nothing after a few minutes? Check spam,{' '}
              <button type="button" disabled={resent === 'sending'} onClick={() => void sendAgain()} className="font-semibold text-ember-700 underline underline-offset-4">
                send it again
              </button>
              , or{' '}
              <button type="button" onClick={() => { setSentTo(null); setResent('no'); }} className="font-semibold text-ember-700 underline underline-offset-4">
                use a different email
              </button>
              .
            </p>
            <p aria-live="polite" className="mt-3 text-[14px] text-sand-700">
              {resent === 'sent' ? 'Sent. Use the newest email: older links may stop working.' : resent === 'failed' ? 'That did not work. Wait a minute, then try again.' : ''}
            </p>
          </div>
        ) : (
        <form onSubmit={submit} noValidate className="w-full max-w-md">
          <Link to="/" className="mb-10 inline-block lg:hidden" aria-label="Foil home">
            <Logo />
          </Link>
          <h1 className="font-display text-[36px] font-extrabold leading-tight text-ember-900">{profileOnly ? 'Finish your account' : 'Create your account'}</h1>
          {profileOnly && <p className="mt-2 text-[15px] text-sand-700">You are signed in as <b className="break-all font-semibold text-sand-900">{session?.user.email}</b>. Foil only needs your name.</p>}
          <p className="mt-2 break-words text-[15px] text-sand-700">{page ? <>Page to test: <b className="font-semibold text-sand-900">{shortPage(page)}</b></> : invited ? 'Use the email address the invite was sent to.' : 'Then add the page you want to test.'}</p>
          <p className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-[2px] border border-ember-200 bg-canary-50 px-3 py-2 text-[13.5px] text-sand-800 lg:hidden">
            <span>
              <b className="font-semibold">{plan.name}</b>
              {isTrial ? `, ${TRIAL_DAYS} days free` : ', free'}. No card.
            </span>
            {!invited && <Link to="/pricing" className="font-semibold text-ember-700 underline underline-offset-4">Change</Link>}
          </p>

          <div className="mt-8 space-y-5">
            <div>
              <label htmlFor="su-name" className="label">Your name</label>
              <input
                id="su-name"
                autoFocus
                autoComplete="name"
                className={cx('input mt-1.5 h-11 text-[15px]', err && 'input-error')}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setErr(null);
                }}
                aria-invalid={!!err}
                aria-describedby={err ? 'su-name-err' : undefined}
              />
              {err && <p id="su-name-err" className="mt-1.5 text-[13px] text-red-600">{err}</p>}
            </div>
            {!profileOnly && (
              <>
                <div>
                  <label htmlFor="su-email" className="label">Email</label>
                  <input
                    id="su-email"
                    type="email"
                    autoComplete="email"
                    className={cx('input mt-1.5 h-11 text-[15px]', fieldErr.email && 'input-error')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={!!fieldErr.email}
                    aria-describedby={fieldErr.email ? 'su-email-err' : undefined}
                  />
                  {fieldErr.email && <p id="su-email-err" className="mt-1.5 text-[13px] text-red-600">{fieldErr.email}</p>}
                </div>
                <div>
                  <label htmlFor="su-pw" className="label">Password</label>
                  <input
                    id="su-pw"
                    type="password"
                    autoComplete="new-password"
                    className={cx('input mt-1.5 h-11 text-[15px]', fieldErr.pw && 'input-error')}
                    value={pw}
                    onChange={(e) => setPw(e.target.value)}
                    aria-invalid={!!fieldErr.pw}
                    aria-describedby="su-pw-hint"
                  />
                  <p id="su-pw-hint" className={cx('mt-1.5 text-[13px]', fieldErr.pw ? 'text-red-600' : 'text-sand-500')}>{fieldErr.pw ?? 'At least 8 characters.'}</p>
                </div>
              </>
            )}
            <div>
              <label htmlFor="su-co" className="label">Company <span className="font-normal text-sand-500">(optional)</span></label>
              <input id="su-co" autoComplete="organization" className="input mt-1.5 h-11 text-[15px]" value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div>
              <label htmlFor="su-role" className="label">Your role</label>
              <select id="su-role" className="input mt-1.5 h-11 text-[15px]" value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            {!page && !invited && <fieldset>
              <legend className="label">What brings you here</legend>
              <div className="mt-2 space-y-2">
                {FOCUS.map((f) => (
                  <label
                    key={f.id}
                    className={cx(
                      'flex cursor-pointer gap-3 rounded-[2px] border p-3.5 transition-colors',
                      focus === f.id ? 'border-ember-700 bg-canary-50' : 'border-ember-200 bg-white hover:border-ember-400',
                    )}
                  >
                    <input type="radio" name="focus" value={f.id} checked={focus === f.id} onChange={() => setFocus(f.id)} className="mt-1 accent-[#213588]" />
                    <span>
                      <span className="block text-[14.5px] font-semibold text-sand-900">{f.t}</span>
                      <span className="block text-[13px] text-sand-600">{f.d}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>}
          </div>

          {formErr && (
            <p role="alert" className="mt-6 rounded-[2px] bg-red-50 px-3 py-2.5 text-[13.5px] text-red-700">
              {formErr}{' '}
              {/already has an account/.test(formErr) && <Link to="/signin" className="font-semibold underline">Sign in</Link>}
            </p>
          )}
          <button type="submit" disabled={busy} className="press mt-8 inline-flex h-12 w-full items-center justify-center gap-2 bg-canary-300 font-display text-[21px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300 disabled:opacity-70">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Continue <ArrowRight className="h-4 w-4" />
          </button>
          <p className="mt-3 text-center text-[13px] text-sand-600">
            {isTrial ? `${TRIAL_DAYS} days free. No card.` : 'Free. No card.'} By continuing you agree to the <Link to="/terms" className="underline underline-offset-4">Terms</Link> and{' '}
            <Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link>.{' '}
            {!invited && (
              <Link to="/pricing" className="hidden font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 lg:inline">
                Change plan
              </Link>
            )}
          </p>
          <p className="mt-4 text-center text-[13px] text-sand-600">
            {profileOnly ? (
              <>Not you? <button type="button" onClick={() => void signOut()} className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Sign out</button></>
            ) : (
              <>Already have an account? <Link to="/signin" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Sign in</Link></>
            )}
          </p>
        </form>
        )}
      </main>
    </div>
  );
}
