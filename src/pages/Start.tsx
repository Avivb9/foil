import { ArrowRight } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { cx } from '../components/ui';
import { TRIAL_DAYS, planById } from '../data/pricing';
import { useApp } from '../store/app';
import { useOnboarding } from '../store/onboarding';
import { useUI } from '../store/ui';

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

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErr('Add your name so the slip knows who routed it.');
      return;
    }
    setSignup({ name: name.trim(), company: company.trim(), role, focus, plan: plan.id, startedAt: new Date().toISOString() });
    setProfile({ ...profile, name: name.trim(), title: role });
    setWelcomed(false);
    openIntro();
    nav(focus === 'positioning' ? '/spars' : '/deals/berlin');
  };

  return (
    <div className="grid min-h-screen bg-[#f6f7fa] lg:grid-cols-[1fr_minmax(0,560px)]">
      <aside className="hidden flex-col justify-between bg-ember-800 p-12 text-white lg:flex">
        <Link to="/" aria-label="Foil home">
          <Logo dark />
        </Link>
        <div className="max-w-md">
          <p className="display text-[34px] font-bold leading-tight">Your first slip is already on the desk.</p>
          <p className="mt-4 text-[16px] leading-relaxed text-ember-100">
            Sign up and you land in the Berlin sample deal: five desks, three vendors, every stamp backed by a quote you can check.
          </p>
        </div>
        <div className="max-w-md border-y border-ember-600 py-4">
          <p className="typed text-[12px] text-ember-200">Your plan</p>
          <p className="display mt-1 text-[24px] font-bold text-canary-200">
            {plan.name}
            {isTrial ? ` · ${TRIAL_DAYS}-day trial` : ''}
          </p>
          <p className="mt-1 text-[13.5px] text-ember-100">
            {isTrial ? `Then $${plan.price} ${plan.unit}, only if you choose to stay. Nothing is charged automatically.` : 'Free for as long as you like.'}
          </p>
        </div>
        <p className="text-[13px] text-ember-200">No card. Your workspace stays in this browser until you connect a page.</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-10">
        <form onSubmit={submit} noValidate className="w-full max-w-md">
          <Link to="/" className="mb-10 inline-block lg:hidden" aria-label="Foil home">
            <Logo />
          </Link>
          <h1 className="display text-[30px] font-bold text-ember-900">Open your workspace</h1>
          <p className="mt-2 text-[15px] text-sand-700">Three fields, then the sample deal.</p>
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

          <button type="submit" className="press mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[3px] bg-ember-700 text-[15px] font-semibold text-white hover:bg-ember-800">
            {isTrial ? `Start my ${plan.name} trial` : 'Open the sample deal'} <ArrowRight className="h-4 w-4" />
          </button>
          <p className="mt-3 text-center text-[13px] text-sand-600">
            No card needed. Cancel anytime.{' '}
            <Link to="/pricing" className="hidden font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 lg:inline">
              Change plan
            </Link>
          </p>
          <p className="mt-4 text-center text-[13px] text-sand-600">
            Already set up? <Link to="/deals" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Go to your deals</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
