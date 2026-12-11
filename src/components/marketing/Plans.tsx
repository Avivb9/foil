import { Check, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { openPortal, startCheckout, useCloud } from '../../lib/cloud';
import { PLANS, priceFor, type Billing } from '../../data/pricing';
import { cx } from '../ui';
import { PrimaryLink, SecondaryLink } from './Site';

const AGENCY_URL = 'https://avivbraun.com/?utm_source=foil&utm_medium=app&utm_campaign=portfolio&utm_content=pricing_agency';

export function BillingToggle({ value, onChange, dark }: { value: Billing; onChange: (b: Billing) => void; dark?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Billing period" className={cx('inline-flex border-2 p-1', dark ? 'border-ember-600 bg-ember-800' : 'border-ember-700 bg-white')}>
      {(
        [
          ['monthly', 'Monthly'],
          ['annual', 'Yearly, 2 months free'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={cx(
            'press h-9 whitespace-nowrap px-3.5 font-display text-[16px] font-bold uppercase tracking-[0.02em]',
            value === id ? (dark ? 'bg-canary-300 text-ember-900' : 'bg-ember-900 text-white') : dark ? 'text-ember-200 hover:text-white' : 'text-ember-800 hover:bg-ember-50',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function BuyButton({ plan, label, billing, featured }: { plan: string; label: string; billing: Billing; featured?: boolean }) {
  const account = useCloud((s) => s.account);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const subscribed = !!account?.hasBilling && ['active', 'past_due', 'trialing'].includes(account.status);
  const current = subscribed && account?.plan === plan;
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (subscribed) await openPortal();
      else await startCheckout(plan, billing);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Checkout is unavailable right now.');
      setBusy(false);
    }
  };
  return (
    <>
      <button
        onClick={go}
        disabled={busy}
        className={cx(
          'press inline-flex h-12 w-full items-center justify-center gap-2 font-display text-[19px] font-extrabold uppercase disabled:opacity-70',
          featured ? 'bg-canary-300 text-ember-900 hover:bg-white' : 'border-2 border-ember-500 text-white hover:border-canary-300 hover:text-canary-300',
        )}
      >
        {busy && <Loader2 className="h-4 w-4 animate-spin" />}
        {current ? 'Manage your plan' : subscribed ? `Switch to ${label}` : `Choose ${label}`}
      </button>
      {err && <p role="alert" className="mt-2 text-center text-[12.5px] text-red-300">{err}</p>}
    </>
  );
}

export function PlanGrid({ billing }: { billing: Billing }) {
  const hasAccount = useCloud((s) => !!s.account);
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {PLANS.map((p) => {
        const price = priceFor(p, billing);
        const to = `/start?plan=${p.id}`;
        return (
          <section key={p.id} aria-labelledby={`plan-${p.id}`} className={cx('flex flex-col border-2 bg-ember-800 p-6 text-white', p.featured ? 'border-canary-300' : 'border-ember-600')}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 id={`plan-${p.id}`} className={cx('form-title whitespace-nowrap text-[20px]', p.featured ? 'text-canary-300' : 'text-ember-200')}>{p.name}</h3>
              {p.featured && <span className="bg-red-500 px-2 py-0.5 font-display text-[13px] font-extrabold uppercase italic text-white">Best place to start</span>}
            </div>
            <p className="mt-2 min-h-[2.75rem] text-[14px] leading-snug text-ember-200">{p.blurb}</p>
            <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-[48px] font-extrabold leading-none text-white">{price === null ? 'Custom' : `$${price}`}</span>
              {billing === 'annual' && !!p.price && <span className="typed text-[18px] text-ember-300 line-through">${p.price}</span>}
              <span className="text-[13px] text-ember-200">
                {p.unit}
                {billing === 'annual' && p.price ? ', billed yearly' : ''}
              </span>
            </p>
            <p className="mt-3 border-y border-ember-600 py-2 font-display text-[17px] font-bold uppercase tracking-[0.01em] text-canary-200">{p.runs}</p>
            <ul className="mt-4 flex-1 space-y-2.5">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-[14px] leading-snug text-ember-100">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-canary-300" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-6">
              {p.price === null ? (
                <a href={AGENCY_URL} className="press inline-flex h-12 w-full items-center justify-center border-2 border-ember-500 font-display text-[19px] font-extrabold uppercase text-white hover:border-canary-300 hover:text-canary-300">
                  {p.cta}
                </a>
              ) : hasAccount && p.trial ? (
                <BuyButton plan={p.id} label={p.name} billing={billing} featured={p.featured} />
              ) : hasAccount && p.price === 0 ? (
                <Link to="/deals" className="press inline-flex h-12 w-full items-center justify-center border-2 border-ember-500 font-display text-[19px] font-extrabold uppercase text-white hover:border-canary-300 hover:text-canary-300">
                  Open your deals
                </Link>
              ) : p.featured ? (
                <PrimaryLink to={to} className="w-full">{p.cta}</PrimaryLink>
              ) : (
                <SecondaryLink to={to} className="w-full">{p.cta}</SecondaryLink>
              )}
              <p className="mt-2.5 text-center text-[12.5px] text-ember-300">
                {hasAccount && p.trial ? 'Secure checkout by Stripe. Cancel anytime.' : p.trial ? 'No card needed. Cancel anytime.' : p.price === 0 ? 'No card, no time limit.' : 'Client work, priced per engagement.'}
              </p>
            </div>
          </section>
        );
      })}
    </div>
  );
}
