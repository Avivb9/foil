import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Hero } from '../components/marketing/Hero';
import { BillingToggle, PlanGrid } from '../components/marketing/Plans';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { PageResult } from '../components/result/PageResult';
import { AB, BASELINE, JUDGE, RELIABILITY, TOTALS, VENDORS, pct } from '../data/committee';
import { EXAMPLE_KINDS, example, type Version } from '../data/example';
import { TRIAL_DAYS, type Billing } from '../data/pricing';
import { useTestLink } from '../lib/testLink';

const H2 = 'text-balance font-display text-[34px] font-extrabold leading-[1.04] sm:text-[44px]';
const TEXT_LINK = 'inline-flex items-center gap-2 py-2 text-[16px] font-semibold text-white underline decoration-canary-300 decoration-2 underline-offset-4 hover:text-canary-300';

const STEPS = [
  { t: 'Paste', d: 'Give Foil your page address. It drafts who is buying and what each person needs. You fix what is wrong, and add competitors if you like.' },
  { t: 'Read', d: 'Five AI buyers read the same saved text and rate every vendor on every need. They can say no, and they can choose nobody.' },
  { t: 'Fix', d: 'See who blocks you, the need behind it and the sentence they stopped at. Rewrite that sentence and ask the same buyers again, before you publish anything.' },
];

const DEEPER = [
  { t: 'Competitor pages', d: 'Your page is read next to the pages it competes with, so you see where a rival answers a question you leave open.', to: '/deals/berlin', l: 'See the example deal' },
  { t: 'Your own buyers', d: 'Describe the people you really sell to and what makes them say no. Add the objection that lost you a deal, and they will look for the answer on every page you test.', to: '/buyers', l: 'See the buyers' },
  { t: 'Positioning', d: 'No page yet? Write one positioning statement. A quick check scores each part and suggests a rewrite, then the same five AI buyers say where they would stop reading.', to: '/positioning', l: 'See a positioning check' },
];

const FAQ = [
  {
    q: 'Will this tell me if a real deal closes?',
    a: 'No. Real buyers also read reviews, ask peers and talk to sales. Foil shows which sentence on your own page a careful buyer would stop at. That is the part you control.',
  },
  {
    q: 'Why should I trust AI buyers?',
    a: `You can check them. Quotes are matched against the page, and the final decision is worked out by code, not by the AI. We also scored the AI against one product marketer’s answer key: ${pct(JUDGE.gemini.agreement)} agreement.`,
  },
  {
    q: 'How is this different from asking a chatbot?',
    a: 'A chatbot gives you one opinion, once. Foil asks five separate buyers who each check their own needs, on the same saved text, about 20 times. It looks up every quote on your page and counts the answers. Then you rewrite a sentence, and the same buyers read both versions. You can also test a paragraph that says nothing, to check that the buyers are not fooled by empty words.',
  },
  {
    q: 'What is a run?',
    a: 'One full read: five buyers read every page in the deal, rate each vendor and reach a decision. One run can be luck. About 20 runs show a pattern.',
  },
  {
    q: 'Do I have to publish a change to test it?',
    a: 'No. Write the new paragraph in Foil, and the buyers read your page with it and without it. Foil says whether the change is clear or could be luck. Your live page stays as it is.',
  },
  {
    q: 'Which pages can it read?',
    a: 'Public pages, such as pricing, product, security or integrations. Foil saves the text once, so every run reads the same words.',
  },
  {
    q: 'What happens to my pages?',
    a: 'Foil saves the text of each page in your account. When the buyers read it, the text goes to an AI model provider, today Google Gemini. The privacy policy names every provider.',
  },
  {
    q: 'What happens when my trial ends?',
    a: `Nothing is charged. After ${TRIAL_DAYS} days you choose a plan or stay on Free, and your work stays where it is.`,
  },
];

export default function Landing() {
  const [version, setVersion] = useState<Version>('before');
  const [billing, setBilling] = useState<Billing>('monthly');
  const [gem] = RELIABILITY;
  const testLink = useTestLink();

  return (
    <div className="min-h-screen bg-ember-900 text-white">
      <SiteHeader />

      <main>
        <Hero />

        <section aria-labelledby="sample-title" className="border-t border-ember-700 bg-ember-800">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h2 id="sample-title" className={H2}>What a finished test looks like</h2>
                <p className="mt-4 text-[17px] leading-relaxed text-ember-200">
                  Example: a Berlin company compares {VENDORS.slice(0, -1).join(', ')} and {VENDORS[VENDORS.length - 1]}. We added two made-up paragraphs to a copy of {AB.vendor}’s pricing page and ran it again. The added text says nothing about {AB.vendor}’s real product.
                </p>
              </div>
              <div role="group" aria-label="Example version" className="inline-flex border-2 border-ember-600 p-1">
                {([['before', 'Before the edit'], ['after', 'After the edit']] as const).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={version === id} onClick={() => setVersion(id)} className={'press h-11 px-4 font-display text-[18px] font-bold ' + (version === id ? 'bg-canary-300 text-ember-900' : 'text-ember-100 hover:text-white')}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <PageResult {...example(version)} kinds={EXAMPLE_KINDS} wasLabel="Before the added text" meta="Example" />
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8">
          <h2 className={H2}>How it works</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.t} className="border-t-4 border-canary-300 pt-5">
                <h3 className="font-display text-[30px] font-extrabold leading-none">{i + 1}. {s.t}</h3>
                <p className="mt-3 text-[16px] leading-relaxed text-ember-200">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-16 grid gap-6 border-t border-ember-700 pt-12 lg:grid-cols-2 lg:gap-12">
            <h2 className={H2}>Today you find out on the win-loss call.</h2>
            <p className="text-[17px] leading-relaxed text-ember-200">
              Colleagues review the page and agree with it. Months later a deal goes quiet, and someone says “security didn’t like it”. That gives you nothing to fix. Foil gives you the buyer, the need and the sentence while you can still change the page.
            </p>
          </div>
        </section>

        <section className="border-t border-ember-700 bg-ember-800">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <h2 className={H2}>Go deeper when you need to</h2>
            <ul className="mt-8 divide-y divide-ember-600 border-y border-ember-600">
              {DEEPER.map((d) => (
                <li key={d.t} className="grid gap-2 py-6 md:grid-cols-[220px_1fr_auto] md:items-baseline md:gap-8">
                  <h3 className="font-display text-[26px] font-extrabold leading-tight">{d.t}</h3>
                  <p className="max-w-[60ch] text-[16px] leading-relaxed text-ember-200">{d.d}</p>
                  <Link to={d.to} className={TEXT_LINK}>{d.l}</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="evidence" className="mx-auto grid max-w-6xl scroll-mt-20 gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
          <div>
            <h2 className={H2}>How we check the AI</h2>
            <dl className="mt-8 divide-y divide-ember-700 border-y border-ember-700">
              {[
                { k: pct(JUDGE.gemini.agreement), v: `agreement with a product marketer’s answer key (κ ${JUDGE.gemini.kappa.toFixed(2)}, a score that takes out lucky agreement; 1 is perfect). One person wrote the key: Aviv Braun, who makes Foil.` },
                { k: pct(gem.quotes.p), v: 'of quotes were found word for word on the page. If a quote is not there, the buyer’s “yes” does not count.' },
                { k: pct(JUDGE.stable), v: `of verdicts stayed the same on a repeat run, across ${JUDGE.items} test items.` },
              ].map((r) => (
                <div key={r.v} className="grid grid-cols-[104px_1fr] items-baseline gap-4 py-5">
                  <dt className="font-display text-[44px] font-extrabold leading-none text-canary-300">{r.k}</dt>
                  <dd className="text-[16px] leading-relaxed text-ember-100">{r.v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-[15px] text-ember-200">Measured over {TOTALS.committeeRuns} runs. In the first {BASELINE.noDecision.n}, the buyers chose no vendor {BASELINE.noDecision.k} times.</p>
            <Link to="/lab" className={TEXT_LINK + ' mt-2'}>
              Read the full experiment <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <div className="self-start bg-white p-6 text-sand-900 sm:p-8">
            <h2 className="flex items-center gap-3 font-display text-[28px] font-extrabold leading-tight text-ember-900">What it won’t tell you</h2>
            <ul className="mt-5 space-y-4 text-[16px] leading-relaxed">
              <li>Whether a real deal closes. Buyers also read reviews, ask peers and talk to sales.</li>
              <li>Small differences. About 20 runs only shows big changes, and the result says when it is not clear.</li>
              <li>Anything the page does not say. The buyers read text, not demos or calls.</li>
            </ul>
          </div>
        </section>

        <section className="border-t border-ember-700 bg-ember-800">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h2 className={H2}>Start free. Pay to test your own pages.</h2>
                <p className="mt-4 text-[17px] leading-relaxed text-ember-200">Solo starts with {TRIAL_DAYS} days free. No card.</p>
              </div>
              <BillingToggle value={billing} onChange={setBilling} dark />
            </div>
            <div className="mt-10">
              <PlanGrid billing={billing} />
            </div>
            <Link to="/pricing" className={TEXT_LINK + ' mt-4'}>See full pricing</Link>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-5 py-20 sm:px-8">
          <h2 className={H2}>Questions</h2>
          <div className="mt-6 divide-y divide-ember-700 border-y border-ember-700">
            {FAQ.map((f) => (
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

        <section className="bg-canary-300 text-ember-900">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-16 sm:px-8 md:flex-row md:items-center">
            <h2 className="max-w-[18ch] text-balance font-display text-[40px] font-extrabold leading-none sm:text-[54px]">Find out who says no before your buyer does.</h2>
            <div className="shrink-0">
              <Link to={testLink} className="press inline-flex h-14 items-center gap-2 bg-ember-900 px-7 font-display text-[22px] font-bold text-white hover:bg-ember-700">
                Test my page <ArrowRight className="h-5 w-5" aria-hidden />
              </Link>
              <p className="mt-3 text-[15px] font-medium">{TRIAL_DAYS} days free. No card.</p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
