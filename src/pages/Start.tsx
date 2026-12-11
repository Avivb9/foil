import { ArrowRight, Loader2, MailCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { cx } from '../components/ui';
import { TRIAL_DAYS, planById } from '../data/pricing';
import { useApp } from '../store/app';
import { useOnboarding } from '../store/onboarding';
import { useUI } from '../store/ui';
import { signUp, startAccount, useCloud } from '../lib/cloud';

const ROLES = ['Product marketing', 'Founder', 'Marketing lead', 'Sales or solutions', 'Product', 'Other'];
const FOCUS = [
  { id: 'blocker', t: 'Find who blocks our deals', d: 'Route our pricing and product pages past the committee.' },
  { id: 'launch', t: 'Pressure-test a launch page', d: 'Check new copy before it ships.' },
  { id: 'positioning', t: 'Sharpen our positioning', d: 'Start with the positioning spar.' },
];

export default function Start() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const plan = planById(params.get('plan')) ?? planById('free')!;
  const isTrial = !!plan.trial;
  useEffect(() => {
    document.title = isTrial ? `Start your ${plan.name} trial | Foil` : 'Start free | Foil';
  }, [isTrial, plan.name]);
  const setSignup = useOnboarding((s) => s.setSignup);
  const setWelcomed = useOnboarding((s) => s.setWelcomed);
  const setProfile = useApp((s) => s.setProfile);
  const profile = useApp((s) => s.profile);
  const openIntro = useUI((s) => s.openIntro);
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
  const { session, account, needsProfile } = useCloud();
  useEffect(() => {
    if (session && account) nav('/deals', { replace: true });
  }, [session, account, nav]);
  const profileOnly = !!session && needsProfile;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const fe: { email?: string; pw?: string } = {};
    if (!profileOnly && !/^\S+@\S+\.\S+$/.test(email)) fe.email = 'Enter a work email. We send your confirmation link there.';
    if (!profileOnly && pw.length < 8) fe.pw = 'Use at least 8 characters.';
    setFieldErr(fe);
    if (name.trim().length < 2) setErr('Add your name so the match report knows whose it is.');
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
      setWelcomed(false);
      openIntro();
      nav(focus === 'positioning' ? '/spars' : '/deals/berlin');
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
          <p className="broadcast text-[64px] leading-[0.86]">Your squad is<br /><span className="text-canary-300">warming up.</span></p>
          <p className="mt-4 text-[16px] leading-relaxed text-ember-100">
            Sign up and you land in the Berlin sample match: five players, three vendors, every call backed by a quote you can check.
          </p>
        </div>
        <div className="max-w-md border-y border-ember-600 py-4">
          <p className="typed text-[12px] text-ember-200">Your plan</p>
          <p className="display mt-1 text-[24px] font-bold text-canary-200">
            {plan.name}
            {isTrial ? ` · ${TRIAL_DAYS}-day trial` : ''}
          </p>
          <p className="mt-1 text-[13.5px] text-ember-100">
            {isTrial ? `Then $${plan.price} ${plan.unit}, only if you add a card. Nothing is charged automatically.` : 'Free for as long as you like.'}
          </p>
        </div>
        <p className="text-[13px] text-ember-200">No card. Your deals are saved to your account, so they follow you to any browser.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        {sentTo ? (
          <div className="w-full max-w-md" role="status">
            <MailCheck className="h-8 w-8 text-ember-700" aria-hidden />
            <h1 className="display mt-3 text-[30px] font-bold text-ember-900">Check your inbox</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-sand-700">
              We sent a confirmation link to <b className="text-sand-900">{sentTo}</b>. Open it in this browser and the sample deal opens straight away.
            </p>
            <p className="mt-6 text-[13.5px] text-sand-600">
              Nothing after a few minutes? Check spam, or{' '}
              <button type="button" onClick={() => setSentTo(null)} className="font-semibold text-ember-700 underline underline-offset-4">
                use a different email
              </button>
              .
            </p>
          </div>
        ) : (
        <form onSubmit={submit} noValidate className="w-full max-w-md">
          <Link to="/" className="mb-10 inline-block lg:hidden" aria-label="Foil home">
            <Logo />
          </Link>
          <h1 className="display text-[30px] font-bold text-ember-900">Open your workspace</h1>
          <p className="mt-2 text-[15px] text-sand-700">A few fields, then the sample deal.</p>
          <p className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-[2px] border border-dashed border-ember-300 bg-canary-50 px-3 py-2 text-[13.5px] text-sand-800 lg:hidden">
            <span>
              <b className="font-semibold">{plan.name}</b>
              {isTrial ? `, ${TRIAL_DAYS} days free` : ', free'}. No card.
            </span>
            <Link to="/pricing" className="font-semibold text-ember-700 underline underline-offset-4">Change</Link>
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
                  <label htmlFor="su-email" className="label">Work email</label>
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
              <label htmlFor="su-co" className="label">Company <span className="font-normal normal-case tracking-normal text-sand-500">(optional)</span></label>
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
            <fieldset>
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
            </fieldset>
          </div>

          {formErr && (
            <p role="alert" className="mt-6 rounded-[2px] bg-red-50 px-3 py-2.5 text-[13.5px] text-red-700">
              {formErr}{' '}
              {/already has an account/.test(formErr) && <Link to="/signin" className="font-semibold underline">Sign in</Link>}
            </p>
          )}
          <button type="submit" disabled={busy} className="press mt-8 inline-flex h-12 w-full items-center justify-center gap-2 bg-canary-300 font-display text-[21px] font-extrabold uppercase text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300 disabled:opacity-70">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {isTrial ? `Start my ${plan.name} trial` : 'Open the sample deal'} <ArrowRight className="h-4 w-4" />
          </button>
          <p className="mt-3 text-center text-[13px] text-sand-600">
            No card needed. By continuing you agree to the <Link to="/terms" className="underline underline-offset-4">Terms</Link> and{' '}
            <Link to="/privacy" className="underline underline-offset-4">Privacy Policy</Link>.{' '}
            <Link to="/pricing" className="hidden font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 lg:inline">
              Change plan
            </Link>
          </p>
          <p className="mt-4 text-center text-[13px] text-sand-600">
            Already have an account? <Link to="/signin" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Sign in</Link>
          </p>
        </form>
        )}
      </main>
    </div>
  );
}
