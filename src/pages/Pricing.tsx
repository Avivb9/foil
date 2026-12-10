import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PrimaryLink, SecondaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { cx } from '../components/ui';
import { PLANS, SHOW_PLACEHOLDER_NOTICE } from '../data/pricing';

export default function Pricing() {
  return (
    <div className="min-h-screen bg-[#f6f7fa]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-14 sm:px-8">
        <div className="max-w-2xl">
          <h1 className="display text-[40px] font-extrabold leading-tight text-ember-900 sm:text-[48px]">Pay for committee runs, not seats you forget.</h1>
          <p className="mt-4 text-[17px] leading-relaxed text-sand-700">
            Every plan starts free with the Berlin sample deal and the positioning spar. Upgrade when you want to route your own pages.
          </p>
        </div>

        {SHOW_PLACEHOLDER_NOTICE && (
          <p role="note" className="mt-8 inline-flex items-center gap-3 rounded-[2px] border border-canary-400 bg-canary-100 px-4 py-2.5 text-[13.5px] text-sand-900">
            <span className="form-title text-[11px] text-stamp-red">Draft</span>
            Prices below are placeholders while Foil is in preview. Nothing is charged.
          </p>
        )}

        <div className="mt-10 grid gap-px overflow-hidden rounded-[2px] border border-ember-700 bg-ember-700 md:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p) => (
            <section key={p.id} aria-labelledby={`plan-${p.id}`} className={cx('flex flex-col p-6', p.featured ? 'bg-canary-50' : 'bg-white')}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 id={`plan-${p.id}`} className="form-title text-[15px] text-ember-800">{p.name}</h2>
                {p.featured && <span className="typed text-[12px] text-ember-700">Best place to start</span>}
              </div>
              <p className="mt-2 min-h-[2.75rem] text-[14px] leading-snug text-sand-700">{p.blurb}</p>
              <p className="mt-5 flex items-baseline gap-2">
                <span className="typed text-[40px] font-bold leading-none text-sand-900">{p.price === null ? 'Custom' : `$${p.price}`}</span>
                <span className="text-[13px] text-sand-600">{p.unit}</span>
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
                  <a href="https://avivbraun.com/?utm_source=foil&utm_medium=app&utm_campaign=portfolio&utm_content=pricing_agency" className="press inline-flex h-11 w-full items-center justify-center rounded-[3px] border border-ember-700 bg-white text-[15px] font-semibold text-ember-700 hover:bg-ember-50">
                    {p.cta}
                  </a>
                ) : p.featured ? (
                  <PrimaryLink to="/start" className="w-full">{p.cta}</PrimaryLink>
                ) : (
                  <SecondaryLink to="/start" className="w-full">{p.cta}</SecondaryLink>
                )}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-14 grid gap-8 md:grid-cols-3">
          {[
            { q: 'What is a committee run?', a: 'One simulated committee reading every vendor page in a deal once: five desks, every requirement, every quote checked. A clear result usually takes about 20 runs per version of the page.' },
            { q: 'Can I bring my own model keys?', a: 'On Agency. The published experiment ran on free model tiers, so the cost per run is mostly the time it takes, not the tokens.' },
            { q: 'What happens to my pages?', a: 'Foil stores a frozen text snapshot of each page so re-runs compare like for like. Delete a deal and its snapshots go with it.' },
          ].map((f) => (
            <div key={f.q}>
              <h3 className="text-[16px] font-bold text-sand-900">{f.q}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-sand-700">{f.a}</p>
            </div>
          ))}
        </div>
        <p className="mt-12 text-[14px] text-sand-600">
          Not sure yet? <Link to="/deals/berlin" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Open the sample deal</Link> first.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
