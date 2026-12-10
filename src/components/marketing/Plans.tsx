import { Check } from 'lucide-react';
import { PLANS, priceFor, type Billing } from '../../data/pricing';
import { cx } from '../ui';
import { PrimaryLink, SecondaryLink } from './Site';

const AGENCY_URL = 'https://avivbraun.com/?utm_source=foil&utm_medium=app&utm_campaign=portfolio&utm_content=pricing_agency';

export function BillingToggle({ value, onChange }: { value: Billing; onChange: (b: Billing) => void }) {
  return (
    <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-[3px] border border-ember-700 bg-white p-1">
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
            'press h-9 whitespace-nowrap rounded-[2px] px-3.5 text-[13.5px] font-semibold',
            value === id ? 'bg-ember-700 text-white' : 'text-ember-800 hover:bg-ember-50',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function PlanGrid({ billing }: { billing: Billing }) {
  return (
    <div className="grid gap-px overflow-hidden rounded-[2px] border border-ember-700 bg-ember-700 md:grid-cols-2 lg:grid-cols-4">
      {PLANS.map((p) => {
        const price = priceFor(p, billing);
        const to = `/start?plan=${p.id}`;
        return (
          <section key={p.id} aria-labelledby={`plan-${p.id}`} className={cx('flex flex-col p-6', p.featured ? 'bg-canary-50' : 'bg-white')}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 id={`plan-${p.id}`} className="form-title whitespace-nowrap text-[15px] text-ember-800">{p.name}</h3>
              {p.featured && <span className="typed whitespace-nowrap text-[12px] text-ember-700">Best place to start</span>}
            </div>
            <p className="mt-2 min-h-[2.75rem] text-[14px] leading-snug text-sand-700">{p.blurb}</p>
            <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
              <span className="typed text-[40px] font-bold leading-none text-sand-900">{price === null ? 'Custom' : `$${price}`}</span>
              {billing === 'annual' && !!p.price && <span className="typed text-[16px] text-sand-500 line-through">${p.price}</span>}
              <span className="text-[13px] text-sand-600">
                {p.unit}
                {billing === 'annual' && p.price ? ', billed yearly' : ''}
              </span>
            </p>
            <p className="mt-3 border-y border-dashed border-ember-300 py-2 text-[13px] font-medium text-ember-800">{p.runs}</p>
            <ul className="mt-4 flex-1 space-y-2.5">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-[14px] leading-snug text-sand-800">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-stamp-green" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-6">
              {p.price === null ? (
                <a href={AGENCY_URL} className="press inline-flex h-11 w-full items-center justify-center rounded-[3px] border border-ember-700 bg-white text-[15px] font-semibold text-ember-700 hover:bg-ember-50">
                  {p.cta}
                </a>
              ) : p.featured ? (
                <PrimaryLink to={to} className="w-full">{p.cta}</PrimaryLink>
              ) : (
                <SecondaryLink to={to} className="w-full">{p.cta}</SecondaryLink>
              )}
              <p className="mt-2.5 text-center text-[12.5px] text-sand-600">
                {p.trial ? 'No card needed. Cancel anytime.' : p.price === 0 ? 'No card, no time limit.' : 'Client work, priced per engagement.'}
              </p>
            </div>
          </section>
        );
      })}
    </div>
  );
}
