import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HalfToggle, MatchReport, Scoreboard, type Half } from '../components/match/MatchDay';
import { BillingToggle, PlanGrid } from '../components/marketing/Plans';
import { PrimaryLink, SecondaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { AB, BASELINE, JUDGE, RELIABILITY, TOTALS, VENDORS, pct } from '../data/committee';
import { TRIAL_DAYS, type Billing } from '../data/pricing';

const STEPS = [
  { n: 1, k: 'Kit check', t: 'Freeze', d: 'Each vendor page is captured once and fingerprinted, so every meeting reads identical text and an edit is a controlled change.' },
  { n: 2, k: 'Team talk', t: 'Retrieve', d: 'Every player gets the passages relevant to what they own. Same evidence for every model.' },
  { n: 3, k: 'Kick off', t: 'Judge', d: 'Five role agents rate every vendor on every requirement: met, not met or unclear, with a quote.' },
  { n: 4, k: 'VAR', t: 'Verify', d: 'Each quote is string-matched against the page. A “met” without a real quote is downgraded to “unclear”.' },
  { n: 5, k: 'Final whistle', t: 'Decide', d: 'Code decides, not the model: owners block, desks vote, “no decision” is a real result, the economic buyer can veto.' },
  { n: 6, k: 'Replays', t: 'Measure', d: 'Replay until the effect is clear: Wilson intervals, two-proportion tests and an unedited rival as a placebo.' },
];

const FAQ = [
  {
    q: 'Is this a forecast of my real deal?',
    a: 'No. It is a rehearsal. Real buyers also read reviews, ask peers and talk to sales. Foil tells you which sentence on your own page a careful committee would stop at, which is the part you control.',
  },
  {
    q: 'Why should I trust an AI committee?',
    a: `Because you do not have to take its word. Every verdict carries a quote that is checked against the page, the result is computed by code, and the judge was scored against a product marketer’s answer key: ${pct(JUDGE.gemini.agreement)} agreement, κ ${JUDGE.gemini.kappa.toFixed(2)}.`,
  },
  {
    q: 'What is a “meeting”?',
    a: 'One committee run: five players read the frozen pages, rate every vendor and reach a decision. One result means little; twenty replays tell you something.',
  },
  {
    q: 'Which pages can it read?',
    a: 'Public pages you point it at: pricing, product, security, integrations. Agents read text excerpts, not full sites, and the snapshot is frozen so replays compare like for like.',
  },
  {
    q: 'What happens when my trial ends?',
    a: `Nothing is charged automatically. After ${TRIAL_DAYS} days you choose a plan or carry on with Desk copy, and your deals, snapshots and runs stay where they are.`,
  },
  {
    q: 'Why does the sample start nil-nil?',
    a: `Synthetic buyers tend to be agreeable, so Foil makes walking away a real result. On the live pages all ${BASELINE.noDecision.n} Berlin committees walked away from every vendor. That is the honest starting score.`,
  },
];

export default function Landing() {
  const [half, setHalf] = useState<Half>('first');
  const [billing, setBilling] = useState<Billing>('monthly');
  const touched = useRef(false);

  // Play the second half once on arrival so visitors see what an edit does; never after they touch it.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => {
      if (!touched.current) setHalf('second');
    }, 3200);
    return () => window.clearTimeout(t);
  }, []);
  const choose = (h: Half) => {
    touched.current = true;
    setHalf(h);
  };

  const [gem, groq] = RELIABILITY;

  return (
    <div className="min-h-screen bg-ember-900 text-white">
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-5 pt-12 sm:px-8 lg:pt-16">
          <div className="animate-rise">
            <Scoreboard half={half} />
          </div>
          <h1 className="broadcast mt-7 text-[clamp(60px,10.5vw,152px)] leading-[0.84]">
            Play the deal
            <br />
            <span className="text-canary-300">before the deal.</span>
          </h1>
          <div className="mt-8 flex flex-wrap items-end gap-x-10 gap-y-6">
            <p className="max-w-[36rem] flex-[1_1_28rem] text-[19px] leading-relaxed text-ember-200">
              Foil puts your page in front of a five-person buying committee, next to your rivals’ pages, and replays the meeting 20 times. You get the score, the players who turned, and the line that wins them back.
            </p>
            <div>
              <div className="flex flex-wrap gap-3">
                <PrimaryLink to="/start?plan=pmm" className="h-14 px-7 text-[22px]">
                  Play your first match <ArrowRight className="h-5 w-5" />
                </PrimaryLink>
                <SecondaryLink to="/tour" className="h-14 px-7 text-[22px]">
                  Watch the tour
                </SecondaryLink>
              </div>
              <p className="mt-3 text-[14px] text-ember-300">
                {TRIAL_DAYS} days free, no card. Or{' '}
                <Link to="/deals/berlin" className="font-semibold text-white underline decoration-canary-300 underline-offset-4 hover:text-canary-300">
                  open the sample match
                </Link>{' '}
                without signing up.
              </p>
            </div>
          </div>
        </section>

        {/* The sample match */}
        <section aria-labelledby="sample-title" className="mx-auto max-w-6xl px-5 pb-20 pt-16 sm:px-8">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 id="sample-title" className="display text-[34px] sm:text-[42px]">
                The sample match: {VENDORS.length} vendors, one Berlin deal
              </h2>
              <p className="mt-3 text-[16px] leading-relaxed text-ember-200">
                A Series B in Berlin picks product analytics between {VENDORS.join(', ')}. Switch halves to see what two paragraphs on {AB.vendor}’s pricing page did. The added copy is hypothetical and says nothing about {AB.vendor}’s real product.
              </p>
            </div>
            <HalfToggle half={half} onChange={choose} />
          </div>
          <MatchReport half={half} />
        </section>

        {/* The published experiment, as a stats strip */}
        <section aria-label="The published experiment" className="border-y border-ember-700 bg-ember-800">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 px-5 sm:px-8 lg:grid-cols-4">
            {[
              { k: String(TOTALS.committeeRuns), v: 'meetings in the published experiment' },
              { k: String(TOTALS.agentCalls), v: 'agent calls, every one logged' },
              { k: pct(JUDGE.gemini.agreement), v: `agreement with a PMM’s answer key, κ ${JUDGE.gemini.kappa.toFixed(2)}` },
              { k: pct(gem.quotes.p), v: 'of quotes found verbatim on the page' },
            ].map((r, i) => (
              <div key={r.v} className={'py-7 ' + (i % 2 === 1 ? 'border-l border-ember-600 pl-5 ' : 'pr-5 ') + (i >= 2 ? 'border-t border-ember-600 lg:border-t-0 ' : '') + (i === 2 ? 'lg:border-l lg:pl-5' : '')}>
                <dt className="font-display text-[52px] font-extrabold leading-none text-canary-300">{r.k}</dt>
                <dd className="mt-2 text-[14px] leading-snug text-ember-200">{r.v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Status quo */}
        <section className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,400px)_1fr]">
          <div>
            <h2 className="display text-[36px] sm:text-[44px]">Today you find out in the post-match interview.</h2>
            <p className="mt-5 text-[17px] leading-relaxed text-ember-200">
              The page ships after a polite internal review. Three months later a deal goes dark, and the win-loss call says security never found what it needed. By then the season is gone.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="border-2 border-ember-600 p-6">
              <p className="font-display text-[20px] font-extrabold uppercase text-ember-300">The usual way</p>
              <ul className="mt-4 space-y-3 text-[15.5px] leading-relaxed text-ember-100">
                <li>Colleagues review the copy and agree with it</li>
                <li>Objections arrive from real buyers, one lost deal at a time</li>
                <li>Win-loss interviews months after the decision</li>
                <li>“Security didn’t like it”, with no line to fix</li>
              </ul>
            </div>
            <div className="bg-canary-300 p-6 text-ember-900">
              <p className="font-display text-[20px] font-extrabold uppercase">With Foil</p>
              <ul className="mt-4 space-y-3 text-[15.5px] font-medium leading-relaxed">
                <li>Five players who are allowed to say no, before you publish</li>
                <li>Every objection tied to a quote from your page</li>
                <li>An edit replayed against the same committee before it ships</li>
                <li>The exact player, requirement and sentence to change</li>
              </ul>
            </div>
          </div>
        </section>

        {/* How a match works */}
        <section id="how" className="scroll-mt-20 border-t border-ember-700 bg-ember-800">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <div className="max-w-2xl">
              <h2 className="display text-[36px] sm:text-[44px]">How a match works</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-ember-200">
                You write the team sheet: the buyer, the budget, the status quo and four requirements, each owned by one player. Foil runs every match the same way.
              </p>
            </div>
            <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.n} className="border-l-4 border-canary-300 bg-ember-900 p-6">
                  <p className="font-display text-[15px] font-bold uppercase tracking-[0.04em] text-canary-300">
                    {String(s.n).padStart(2, '0')} · {s.k}
                  </p>
                  <h3 className="mt-1 font-display text-[28px] font-extrabold uppercase leading-none">{s.t}</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-ember-200">{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Evidence */}
        <section id="evidence" className="mx-auto grid max-w-6xl scroll-mt-20 gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,380px)_1fr]">
          <div>
            <h2 className="display text-[36px] sm:text-[44px]">Checked in the VAR room before it reaches you.</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-ember-200">
              A committee that agrees with everything is useless. These are the checks behind every result, measured over {TOTALS.committeeRuns} meetings and {TOTALS.agentCalls} agent calls.
            </p>
            <Link to="/lab" className="mt-6 inline-flex items-center gap-2 text-[16px] font-semibold text-canary-300 underline decoration-canary-300/50 underline-offset-4 hover:text-white">
              Read the full experiment <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              { k: 'Judge agrees with a PMM’s answer key', v: pct(JUDGE.gemini.agreement), s: `κ ${JUDGE.gemini.kappa.toFixed(2)}. A keyword baseline scores ${pct(JUDGE.keyword.agreement)}, κ ${JUDGE.keyword.kappa.toFixed(2)}.` },
              { k: 'Same verdict on a repeat run', v: pct(JUDGE.stable), s: `Across the ${JUDGE.items} answer-key items.` },
              { k: 'Quotes found verbatim on the page', v: pct(gem.quotes.p), s: `Gemini. gpt-oss-120b: ${pct(groq.quotes.p)}. Unverified quotes are downgraded.` },
              { k: 'Agents contradicting themselves', v: pct(gem.contradictions.p), s: `Gemini. gpt-oss-120b: ${pct(groq.contradictions.p)}. Code decides, so this never changes a result.` },
            ].map((r) => (
              <div key={r.k} className="border-2 border-ember-600 p-6">
                <dt className="text-[14px] font-medium text-ember-200">{r.k}</dt>
                <dd className="mt-2 font-display text-[56px] font-extrabold leading-none">{r.v}</dd>
                <dd className="mt-3 text-[13.5px] leading-snug text-ember-300">{r.s}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Warm-up + limits */}
        <section className="border-t border-ember-700">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2">
            <div>
              <h2 className="display text-[32px] sm:text-[38px]">Warm up first: spar the positioning.</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-ember-200">
                Paste one positioning statement and five buyer personas push back on it, score each part against April Dunford’s components, and suggest a rewrite. It is the quick check you run before a page is worth a full match.
              </p>
              <Link to="/spars" className="mt-5 inline-flex items-center gap-2 text-[16px] font-semibold text-canary-300 underline decoration-canary-300/50 underline-offset-4 hover:text-white">
                Open a sample spar <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="border-2 border-red-500 p-6">
              <h2 className="flex items-center gap-3 font-display text-[22px] font-extrabold uppercase">
                <span className="h-6 w-[18px] -rotate-6 bg-red-500" aria-hidden />
                What Foil will not tell you
              </h2>
              <ul className="mt-4 space-y-3 text-[15.5px] leading-relaxed text-ember-100">
                <li>Whether a real deal closes. Buyers also read reviews, ask peers and talk to sales.</li>
                <li>Small effects. About 20 meetings per condition only resolves big swings, and the report says when a result is not clear.</li>
                <li>Anything a page does not say. Agents read text excerpts, not demos or calls.</li>
              </ul>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="border-t border-ember-700 bg-ember-800">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h2 className="display text-[36px] sm:text-[44px]">Start free. Pay when you play your own pages.</h2>
                <p className="mt-4 text-[17px] leading-relaxed text-ember-200">
                  Paid plans start with a {TRIAL_DAYS}-day trial and no card. Pay for meetings, not seats nobody opens.
                </p>
              </div>
              <BillingToggle value={billing} onChange={setBilling} dark />
            </div>
            <div className="mt-10">
              <PlanGrid billing={billing} />
            </div>
            <p className="mt-5 text-[14px] text-ember-300">
              Questions about meetings, seats or cancelling?{' '}
              <Link to="/pricing" className="font-semibold text-white underline decoration-canary-300 underline-offset-4">
                See full pricing
              </Link>
              .
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-5 py-20 sm:px-8">
          <h2 className="display text-[36px]">Questions</h2>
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

        {/* Close */}
        <section className="bg-canary-300 text-ember-900">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-16 sm:px-8 md:flex-row md:items-center">
            <div>
              <h2 className="broadcast text-[44px] leading-[0.9] sm:text-[60px]">Find the player who says no before the buyer does.</h2>
              <p className="mt-3 text-[17px] font-medium">Watch the Berlin match, then play your own page.</p>
            </div>
            <div className="shrink-0">
              <Link
                to="/start?plan=pmm"
                className="press inline-flex h-14 items-center gap-2 bg-ember-900 px-7 font-display text-[22px] font-extrabold uppercase text-white hover:bg-red-600"
              >
                Kick off free <ArrowRight className="h-5 w-5" />
              </Link>
              <p className="mt-3 text-[14px] font-medium">{TRIAL_DAYS}-day trial · no card needed · cancel anytime</p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
