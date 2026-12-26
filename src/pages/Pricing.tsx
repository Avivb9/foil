import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BillingToggle, PlanGrid } from '../components/marketing/Plans';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { BILLING_FAQ, SHOW_PLACEHOLDER_NOTICE, TRIAL_DAYS, type Billing } from '../data/pricing';
import { TEAMS } from '../logic/flags';

export default function Pricing() {
  const [billing, setBilling] = useState<Billing>('monthly');
  const left = useSearchParams()[0].has('canceled');
  useEffect(() => {
    document.title = 'Pricing | Foil';
    window.scrollTo({ top: 0 });
  }, []);
  return (
    <div className="min-h-screen bg-ember-900 text-white">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-14 sm:px-8">
        <div className="max-w-2xl">
          <h1 className="font-display text-[44px] font-extrabold leading-none sm:text-[64px]">Pay for page tests.</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-ember-200">
            Try {TEAMS ? 'Solo or Team' : 'Solo'} free for {TRIAL_DAYS} days. No card. Every plan includes the finished example and positioning checks.
          </p>
        </div>

        {SHOW_PLACEHOLDER_NOTICE && (
          <p role="note" className="mt-8 inline-flex items-center gap-3 rounded-[2px] border border-canary-400 bg-canary-100 px-4 py-2.5 text-[13.5px] text-sand-900">
            <span className="form-title text-[12px] text-stamp-red">Draft</span>
            Prices below are placeholders while Foil is in preview. Nothing is charged.
          </p>
        )}

        {left && <p role="status" className="mt-8 max-w-2xl border-l-4 border-canary-300 bg-ember-800 px-5 py-3 text-[16px]">You left the checkout. Nothing was charged, and your work is where you left it.</p>}

        <div className="mt-8">
          <BillingToggle value={billing} onChange={setBilling} dark />
        </div>
        <div className="mt-6">
          <PlanGrid billing={billing} />
        </div>
        <p className="mt-4 text-[13.5px] text-ember-300">Prices in US dollars, excluding tax. Yearly plans cost 20% less and are billed once a year.</p>

        <section className="mt-16">
          <h2 className="font-display text-[36px] font-extrabold leading-tight">Which plan fits?</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              { q: 'You own the pages for one product.', a: 'Solo. Three page tests, each with your page next to the pages it competes with.' },
              { q: 'Sales keeps asking why deals stall.', a: TEAMS ? 'Team. Marketing, sales and product open the same test, and comment on each objection.' : 'Start with Solo and show them the result. Team, with shared workspaces, comes later.' },
              { q: 'You want to see how it thinks first.', a: 'Free. The example is fully open, before and after the edit.' },
            ].map((f) => (
              <div key={f.q} className="border-l-4 border-canary-300 bg-ember-800 p-6">
                <h3 className="text-[17px] font-bold leading-snug">{f.q}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-ember-200">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16 grid gap-10 lg:grid-cols-[minmax(0,320px)_1fr]">
          <div>
            <h2 className="font-display text-[36px] font-extrabold leading-tight">Billing questions</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ember-200">
              Not sure yet?{' '}
              <Link to="/tour" className="font-semibold text-white underline decoration-canary-300 underline-offset-4">
                Take the two-minute tour
              </Link>{' '}
              or{' '}
              <Link to="/deals/berlin" className="font-semibold text-white underline decoration-canary-300 underline-offset-4">
                see the finished example
              </Link>
              .
            </p>
          </div>
          <div className="divide-y divide-ember-700 border-y border-ember-700">
            {BILLING_FAQ.map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-semibold">
                  {f.q}
                  <span aria-hidden className="font-display text-[24px] font-extrabold text-canary-300 transition-transform duration-200 group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[15.5px] leading-relaxed text-ember-200">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
