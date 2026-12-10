import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BillingToggle, PlanGrid } from '../components/marketing/Plans';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { BILLING_FAQ, SHOW_PLACEHOLDER_NOTICE, TRIAL_DAYS, type Billing } from '../data/pricing';

export default function Pricing() {
  const [billing, setBilling] = useState<Billing>('monthly');
  useEffect(() => {
    document.title = 'Pricing | Foil';
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="min-h-screen bg-[#f6f7fa]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-14 sm:px-8">
        <div className="max-w-2xl">
          <h1 className="display text-[40px] font-extrabold leading-tight text-ember-900 sm:text-[48px]">Pay for committee runs, not seats you forget.</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-sand-700">
            Try Solo PMM or Team free for {TRIAL_DAYS} days, no card needed. Every plan includes the Berlin sample deal and the positioning spar.
          </p>
        </div>

        {SHOW_PLACEHOLDER_NOTICE && (
          <p role="note" className="mt-8 inline-flex items-center gap-3 rounded-[2px] border border-canary-400 bg-canary-100 px-4 py-2.5 text-[13.5px] text-sand-900">
            <span className="form-title text-[11px] text-stamp-red">Draft</span>
            Prices below are placeholders while Foil is in preview. Nothing is charged.
          </p>
        )}

        <div className="mt-8">
          <BillingToggle value={billing} onChange={setBilling} />
        </div>
        <div className="mt-6">
          <PlanGrid billing={billing} />
        </div>
        <p className="mt-4 text-[13.5px] text-sand-600">Prices in US dollars, excluding tax. Yearly billing charges ten months for twelve.</p>

        <section className="mt-16">
          <h2 className="display text-[28px] font-bold text-ember-900">Which plan fits?</h2>
          <div className="mt-6 grid gap-px overflow-hidden rounded-[2px] border border-ember-200 bg-ember-200 md:grid-cols-3">
            {[
              { q: 'You own the pages for one product.', a: 'Solo PMM. Three live deals covers your main competitors and one launch page.' },
              { q: 'Sales keeps asking why deals stall.', a: 'Team. Five seats so sales and product read the same slip and the same quotes.' },
              { q: 'You want to see how it thinks first.', a: 'Desk copy. The Berlin deal is fully open, every stamp and every quote.' },
            ].map((f) => (
              <div key={f.q} className="bg-white p-6">
                <h3 className="text-[16px] font-bold leading-snug text-sand-900">{f.q}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-sand-700">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,320px)_1fr]">
          <div>
            <h2 className="display text-[28px] font-bold text-ember-900">Billing questions</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-sand-700">
              Not sure yet?{' '}
              <Link to="/tour" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">
                Take the two-minute tour
              </Link>{' '}
              or{' '}
              <Link to="/deals/berlin" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">
                open the sample deal
              </Link>
              .
            </p>
          </div>
          <div className="divide-y divide-ember-200 border-y border-ember-200">
            {BILLING_FAQ.map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-sand-900">
                  {f.q}
                  <span aria-hidden className="typed text-[18px] text-ember-600 transition-transform duration-200 group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[15px] leading-relaxed text-sand-700">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
