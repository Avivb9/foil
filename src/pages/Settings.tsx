import { motion } from 'framer-motion';
import { Check, CreditCard, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Section } from '../components/settings/Section';
import { TeamTab } from '../components/settings/TeamTab';
import { ScorePill } from '../components/spar/bits';
import { Avatar, Badge, Button, Field, Modal, Segmented, Toggle, cx } from '../components/ui';
import { BUZZWORDS } from '../data/lexicon';
import { PLANS, TRIAL_DAYS, planById, priceFor, yearlyTotal, type Billing } from '../data/pricing';
import { formatDate } from '../logic/format';
import { BillingToggle } from '../components/marketing/Plans';
import { keepsTrial, runLimit } from '../../api/_lib/plans';
import { hasInvoices, hasSubscription, openPortal, planSummary, startCheckout, usageThisMonth, useCloud } from '../lib/cloud';
import { TEAMS } from '../logic/flags';
import { COMPONENT_KEYS, COMPONENT_LABELS, DEFAULT_WEIGHTS, scoreSnapshot } from '../logic/scoring';
import type { PressureMode, Weights } from '../logic/types';
import { useApp } from '../store/app';
import { toast } from '../store/ui';

const TABS = [
  { id: 'profile', label: 'Profile' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'team', label: 'Team' },
  { id: 'scoring', label: 'Scoring' },
  { id: 'billing', label: 'Billing' },
] as const;
type TabId = (typeof TABS)[number]['id'];
const SHOWN = TABS.filter((t) => TEAMS || t.id !== 'team');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default function Settings() {
  const { tab } = useParams();
  const nav = useNavigate();
  if (tab === 'notifications') return <Navigate to="/settings/profile" replace />;
  if (!SHOWN.some((t) => t.id === tab)) return <Navigate to="/settings/profile" replace />;
  const active = tab as TabId;
  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-20 pt-8 sm:px-8">
      <h1 className="font-display text-[36px] font-extrabold leading-tight text-ember-900">Settings</h1>
      <div className="mt-6 grid gap-8 md:grid-cols-[190px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Settings sections">
          {SHOWN.map((t) => (
            <button
              key={t.id}
              onClick={() => nav(`/settings/${t.id}`)}
              aria-current={active === t.id ? 'page' : undefined}
              className={cx(
                'relative whitespace-nowrap rounded-[3px] px-3 py-2 text-left text-sm font-medium transition',
                active === t.id ? 'bg-white text-sand-900 shadow-card ring-1 ring-sand-200' : 'text-sand-600 hover:bg-sand-200/50 hover:text-sand-900',
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <motion.div key={active} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="min-w-0 space-y-6">
          {active === 'profile' && <ProfileTab />}
          {active === 'workspace' && <WorkspaceTab />}
          {active === 'team' && <TeamTab />}
          {active === 'scoring' && <ScoringTab />}
          {active === 'billing' && <BillingTab />}
        </motion.div>
      </div>
    </div>
  );
}

// ─── Profile ───────────────────────────────────────────────────────────────

function ProfileTab() {
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const workspaceName = useApp((s) => s.workspaceName);
  const alerts = useApp((s) => s.notifyDealbreakers);
  const setAlerts = useApp((s) => s.setNotifyDealbreakers);
  const [form, setForm] = useState(profile);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const dirty = JSON.stringify(form) !== JSON.stringify(profile);

  const save = () => {
    const e: typeof errors = {};
    if (form.name.trim().length < 2) e.name = 'Enter your name';
    if (!EMAIL_RE.test(form.email.trim())) e.email = 'Enter a valid email address';
    setErrors(e);
    if (Object.keys(e).length) return;
    setProfile({ ...form, name: form.name.trim(), email: form.email.trim() });
    toast({ tone: 'success', title: 'Profile saved' });
  };

  return (
    <>
    <Section
      title="Profile"
      description="Your name goes on the reports you make."
      footer={
        <>
          <Button variant="ghost" disabled={!dirty} onClick={() => setForm(profile)}>
            Discard
          </Button>
          <Button variant="primary" disabled={!dirty} onClick={save}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="mb-6 flex items-center gap-4">
        <Avatar name={form.name || 'A B'} size={56} color="#213588" />
        <div>
          <p className="font-semibold">{form.name || 'Your name'}</p>
          <p className="text-sm text-sand-500">
            {[form.title, workspaceName].filter(Boolean).join(' · ') || 'Add your title below'}
          </p>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.name} htmlFor="pf-name">
          <input id="pf-name" className={cx('input', errors.name && 'input-error')} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Title" htmlFor="pf-title">
          <input id="pf-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Work email" error={errors.email} htmlFor="pf-email">
          <input id="pf-email" type="email" className={cx('input', errors.email && 'input-error')} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
      </div>
    </Section>
    <Section title="Alerts" description="Shown under the bell in the app. Foil does not send these by email.">
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <p className="text-sm font-medium">Tell me about new deal-breakers</p>
          <p className="text-[13px] text-sand-600">When a buyer raises one in a positioning check you ran.</p>
        </div>
        <Toggle checked={alerts} label="Tell me about new deal-breakers" onChange={setAlerts} />
      </div>
    </Section>
    </>
  );
}

// ─── Workspace ─────────────────────────────────────────────────────────────

function WorkspaceTab() {
  const workspaceName = useApp((s) => s.workspaceName);
  const setWorkspaceName = useApp((s) => s.setWorkspaceName);
  const resetAll = useApp((s) => s.resetAll);
  const addExamples = useApp((s) => s.addExamples);
  const signedIn = useCloud((s) => !!s.session);
  const [name, setName] = useState(workspaceName);
  const [resetOpen, setResetOpen] = useState(false);
  const nav = useNavigate();

  return (
    <>
      <Section
        title="Workspace"
        description="Usually your company name. It appears at the top of the app."
        footer={
          <Button
            variant="primary"
            disabled={name.trim() === workspaceName || name.trim().length < 2}
            onClick={() => {
              setWorkspaceName(name.trim());
              toast({ tone: 'success', title: 'Workspace renamed' });
            }}
          >
            Save
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Workspace name" htmlFor="ws-name-set" error={name && name.trim().length < 2 ? 'Use at least 2 characters.' : null}>
            <input id="ws-name-set" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section title="Example data" description="The examples show finished positioning checks and reports. They are made up, and labelled Example.">
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              addExamples();
              toast({ tone: 'success', title: 'Examples added', body: 'Find them under Positioning and Reports.' });
            }}
          >
            Add the examples
          </Button>
          <Button icon={<RotateCcw className="h-4 w-4" />} onClick={() => setResetOpen(true)}>
            Reset positioning work
          </Button>
        </div>
      </Section>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset your positioning work?"
        description={signedIn ? 'This deletes your positioning checks, versions, reports, custom buyers and scoring weights. Your page tests stay. You can’t undo this.' : 'This puts the examples back the way they started and removes anything you added here. You can’t undo this.'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              data-autofocus
              onClick={() => {
                resetAll(signedIn);
                setResetOpen(false);
                toast({ tone: 'success', title: 'Reset done' });
                nav('/positioning');
              }}
            >
              Reset
            </Button>
          </>
        }
      />
    </>
  );
}

// ─── Scoring ───────────────────────────────────────────────────────────────

function ScoringTab() {
  const weights = useApp((s) => s.weights);
  const setWeights = useApp((s) => s.setWeights);
  const defaultMode = useApp((s) => s.defaultMode);
  const setDefaultMode = useApp((s) => s.setDefaultMode);
  const spars = useApp((s) => s.spars);
  const [draft, setDraft] = useState<Weights>(weights);
  const total = COMPONENT_KEYS.reduce((a, k) => a + draft[k], 0);
  const dirty = COMPONENT_KEYS.some((k) => draft[k] !== weights[k]);
  const isDefault = COMPONENT_KEYS.every((k) => draft[k] === DEFAULT_WEIGHTS[k]);

  const preview = useMemo(
    () =>
      spars.slice(0, 6).map((s) => {
        const src = s.lastRun ?? { company: s.company, fields: s.draft, mode: s.mode };
        return { s, now: scoreSnapshot(src, weights).overall, next: scoreSnapshot(src, draft).overall };
      }),
    [spars, weights, draft],
  );

  return (
    <>
      <Section
        title="Scoring weights"
        description="How much each part of your positioning counts toward the overall score. They don’t have to add up to 100."
        footer={
          <>
            <Button variant="ghost" icon={<RotateCcw className="h-4 w-4" />} disabled={isDefault} onClick={() => setDraft({ ...DEFAULT_WEIGHTS })}>
              Reset to defaults
            </Button>
            <Button
              variant="primary"
              disabled={!dirty || total === 0}
              onClick={() => {
                setWeights(draft);
                toast({ tone: 'success', title: 'Weights saved', body: 'Every positioning check and report now uses them.' });
              }}
            >
              Save weights
            </Button>
          </>
        }
      >
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-5">
            {COMPONENT_KEYS.map((k) => (
              <div key={k}>
                <div className="mb-1.5 flex items-center justify-between text-sm">
                  <label htmlFor={`w-${k}`} className="font-medium text-sand-800">
                    {COMPONENT_LABELS[k]}
                  </label>
                  <span className="tabular-nums text-sand-500">
                    <span className="font-semibold text-sand-900">{draft[k]}</span> · {total ? Math.round((draft[k] / total) * 100) : 0}%
                  </span>
                </div>
                <input
                  id={`w-${k}`}
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })}
                  className="-my-1.5 h-9 w-full accent-ember-500"
                />
              </div>
            ))}
            {total === 0 && <p className="text-sm font-medium text-red-600">At least one part needs a weight above zero.</p>}
          </div>
          <div className="rounded-[3px] bg-sand-50 p-4">
            <p className="mb-3 text-[13px] font-semibold text-sand-800">What changes in your checks</p>
            {preview.length === 0 && <p className="text-[13px] text-sand-600">Run a positioning check to see the effect here.</p>}
            <ul className="space-y-2.5">
              {preview.map(({ s, now, next }) => (
                <li key={s.id} className="flex items-center gap-2 text-[13px]">
                  <span className="flex-1 truncate font-medium">{s.company}</span>
                  <span className="tabular-nums text-sand-600">{now}</span>
                  <span className="text-sand-300">→</span>
                  <ScorePill score={next} />
                  <span className={cx('w-8 text-right text-xs font-semibold tabular-nums', next - now > 0 ? 'text-emerald-600' : next - now < 0 ? 'text-red-600' : 'text-sand-600')}>
                    {next - now > 0 ? '+' : ''}
                    {next - now || '±0'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section title="How strict the quick check is" description="Used for new positioning checks. You can change it in each one.">
        <Segmented<PressureMode>
          layoutId="def-mode"
          value={defaultMode}
          onChange={(m) => {
            setDefaultMode(m);
            toast({ title: `New checks start on ${m}` });
          }}
          options={[
            { value: 'friendly', label: 'Friendly' },
            { value: 'tough', label: 'Tough' },
            { value: 'brutal', label: 'Brutal' },
          ]}
        />
        <p className="mt-3 text-[13px] text-sand-500">Brutal counts problems 1.4 times and strengths 0.9 times. Friendly counts problems 0.7 times.</p>
      </Section>

      <Section title="What the model checks" description="Every point comes from a visible rule. These are the signals behind each score.">
        <ul className="grid gap-3 text-[13px] text-sand-700 sm:grid-cols-2">
          {[
            ['Buzzwords', 'Costs points wherever they appear. Soft ones (platform, solution, scalable) cost fewer.'],
            ['Numbers and proof', 'Rewards a quantified outcome, a proof source (median, across N customers) and a payback line.'],
            ['Target specificity', 'Looks for a buyer role, company size or stage, an industry and their tech environment.'],
            ['Category clarity', 'Compared with 40+ categories buyers already budget for. Superlatives cost points.'],
            ['Differentiation', 'Rewards a mechanism (“by…”, “using your own…”) and penalizes overlap with the alternatives text.'],
            ['Readability', 'Words per sentence and buzzword density adjust the overall score by −9 to +2.'],
          ].map(([t, d]) => (
            <li key={t} className="rounded-[3px] border border-sand-200 bg-white p-3">
              <p className="font-semibold text-sand-900">{t}</p>
              <p className="mt-0.5 text-sand-600">{d}</p>
            </li>
          ))}
        </ul>
        <p className="mb-2 mt-5 text-[13px] font-semibold text-sand-800">Buzzword list</p>
        <div className="flex flex-wrap gap-1.5">
          {BUZZWORDS.map((b) => (
            <span key={b} className="rounded bg-ember-50 px-1.5 py-0.5 text-xs font-medium text-ember-700 ring-1 ring-inset ring-ember-200">
              {b}
            </span>
          ))}
        </div>
      </Section>
    </>
  );
}

// ─── Billing ───────────────────────────────────────────────────────────────

function BillingTab() {
  const nav = useNavigate();
  const { session, account } = useCloud();
  const [billing, setBilling] = useState<Billing>('monthly');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [runs, setRuns] = useState<number | null>(null);
  const left = useSearchParams()[0].has('canceled');
  useEffect(() => {
    if (account) usageThisMonth().then(setRuns).catch(() => setRuns(null));
  }, [account]);

  if (!session || !account) {
    return (
      <Section title="Plan and billing">
        <p className="max-w-prose text-[14px] leading-relaxed text-sand-700">
          You’re looking at example data. Create an account to test your own pages and save the results. It’s free for {TRIAL_DAYS} days and needs no card.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => nav('/deals/new')}>Test my page</Button>
          <Button onClick={() => nav('/signin?next=/settings/billing')}>Sign in</Button>
        </div>
      </Section>
    );
  }

  const plan = planById(account.plan);
  const effective = planById(account.effective) ?? planById('free')!;
  const shown = account.trialExpired || account.status === 'canceled' ? effective : plan ?? effective;
  const subscribed = hasSubscription(account);
  // On a trial without a card, the dark panel already says all of it.
  const summary = subscribed || account.trialExpired || account.status === 'canceled' ? planSummary(account, (id) => planById(id)?.name ?? id) : null;
  const limit = runLimit(account);
  const statusBadge =
    account.status === 'trialing' && !account.trialExpired
      ? { tone: 'amber' as const, label: 'Trial' }
      : account.status === 'active'
        ? { tone: 'green' as const, label: 'Active' }
        : account.status === 'past_due'
          ? { tone: 'red' as const, label: 'Payment failed' }
          : { tone: 'neutral' as const, label: 'Free' };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Billing is unavailable right now. Try again in a minute.');
      setBusy(null);
    }
  };

  return (
    <>
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-ember-800 px-6 py-5 text-sand-50">
          <div>
            <p className="text-[13px] font-semibold text-ember-200">Your plan</p>
            <p className="mt-1 flex items-center gap-2 font-display text-[28px] font-extrabold leading-tight">
              {shown.name} <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
            </p>
            <p className="text-sm text-sand-200">
              {subscribed && plan && priceFor(plan, account.billing) !== null
                ? `$${priceFor(plan, account.billing)} ${plan.unit}${account.billing === 'annual' ? `, $${yearlyTotal(plan)} billed once a year` : ''}`
                : account.status === 'trialing' && !account.trialExpired
                  ? `Trial ends ${formatDate(account.trialEndsAt ?? '')}. No card on file, so nothing is charged.`
                  : account.status === 'canceled'
                    ? 'Free. Nothing is charged.'
                    : 'Free. No card on file.'}
            </p>
          </div>
          {hasInvoices(account) && (
            <Button icon={<CreditCard className="h-4 w-4" />} disabled={busy !== null} onClick={() => run('portal', openPortal)}>
              {busy === 'portal' ? 'Opening…' : 'Manage billing'}
            </Button>
          )}
        </div>
        <div className="px-6 py-5">
          {summary && <p className={cx('mb-4 text-[13.5px]', summary.tone === 'warn' ? 'text-amber-800' : 'text-sand-700')}>{summary.text}</p>}
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-sand-600">Runs this month</span>
            <span className="font-semibold tabular-nums">
              {limit ? `${runs ?? '…'} of ${limit.toLocaleString('en-US')}` : 'None on Free'}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand-200">
            <motion.div className="h-full rounded-full bg-ember-500" initial={{ width: 0 }} animate={{ width: `${limit ? Math.min(100, ((runs ?? 0) / limit) * 100) : 0}%` }} transition={{ duration: 0.6 }} />
          </div>
          {hasInvoices(account) && <p className="mt-4 text-xs text-sand-500">Card, invoices, plan changes and cancellation are in the billing portal, run by Stripe.</p>}
        </div>
      </section>

      {!subscribed && (
        <Section title="Choose a plan">
          {left && <p role="status" className="mb-4 border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[14px] text-sand-900">You left the checkout. Nothing was charged.</p>}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13.5px] text-sand-700">
              {account.status !== 'trialing' || account.trialExpired ? 'Secure checkout by Stripe. Cancel anytime.' : keepsTrial(account) ? 'Pick now and your trial still runs to the end. The first charge comes after.' : 'Your trial is almost over. Pick now and the first charge is today, or wait until it ends. Your work stays either way.'}
            </p>
            <BillingToggle value={billing} onChange={setBilling} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {PLANS.filter((p) => p.trial && priceFor(p, billing) !== null).map((p) => (
              <div key={p.id} className={cx('flex flex-col rounded-[3px] border p-4', p.featured ? 'border-ember-300 bg-canary-50' : 'border-sand-200 bg-white')}>
                <p className="flex items-baseline justify-between">
                  <span className="font-semibold">{p.name}</span>
                  <span className="font-display text-xl font-bold">
                    ${priceFor(p, billing)} <span className="text-xs font-normal text-sand-500">{p.unit}</span>
                  </span>
                </p>
                {billing === 'annual' && <p className="text-right text-[13px] text-sand-700">${yearlyTotal(p)} billed once a year</p>}
                <p className="mt-2 text-[13px] font-medium text-ember-800">{p.runs}</p>
                <ul className="mt-2 flex-1 space-y-1.5 text-[13px] text-sand-700">
                  {p.features.slice(0, 3).map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button className="mt-4" variant={p.featured ? 'primary' : 'secondary'} disabled={busy !== null} onClick={() => run(p.id, () => startCheckout(p.id, billing, 'settings'))}>
                  {busy === p.id ? 'Opening checkout…' : `Choose ${p.name}`}
                </Button>
              </div>
            ))}
          </div>
        </Section>
      )}
      {err && (
        <p role="alert" className="mt-4 rounded-[2px] bg-red-50 px-3 py-2.5 text-[13.5px] text-red-700">
          {err}
        </p>
      )}
    </>
  );
}
