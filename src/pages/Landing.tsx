import { ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BillingToggle, PlanGrid } from '../components/marketing/Plans';
import { PrimaryLink, SecondaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { RoutingSlip, type SlipState } from '../components/slip/RoutingSlip';
import { Stamp } from '../components/slip/Stamp';
import { AB, BASELINE, JUDGE, RELIABILITY, TOTALS, VENDORS, fmtP, pct } from '../data/committee';
import { TRIAL_DAYS, type Billing } from '../data/pricing';

const STEPS = [
  { n: 1, t: 'Freeze', d: 'Each vendor page is captured once and fingerprinted, so every run reads identical text and an edit is a controlled change.' },
  { n: 2, t: 'Retrieve', d: 'Every desk gets the passages relevant to what it owns. Same evidence for every model.' },
  { n: 3, t: 'Judge', d: 'Five role agents rate every vendor on every requirement: met, not met or unclear, with a quote.' },
  { n: 4, t: 'Verify', d: 'Each quote is string-matched against the page. A “met” without a real quote is downgraded to “unclear”.' },
  { n: 5, t: 'Decide', d: 'Code decides, not the model: owners block, desks vote, “no decision” is a candidate, the economic buyer can veto.' },
  { n: 6, t: 'Measure', d: 'Repeat until the effect is clear: Wilson intervals, two-proportion tests and a placebo vendor.' },
];

const FAQ = [
  {
    q: 'Is this a forecast of my real deal?',
    a: 'No. It is a rehearsal. Real buyers also read reviews, ask peers and talk to sales. Foil tells you which sentence on your own page a careful committee would stop at, which is the part you control.',
  },
  {
    q: 'Why should I trust an AI committee?',
    a: `Because you do not have to take its word. Every verdict carries a quote that is checked against the page, the decision is computed by code, and the judge was scored against a product marketer’s answer key: ${pct(JUDGE.gemini.agreement)} agreement, κ ${JUDGE.gemini.kappa.toFixed(2)}.`,
  },
  {
    q: 'Which pages can it read?',
    a: 'Public pages you point it at: pricing, product, security, integrations. Agents read text excerpts, not full sites, and the snapshot is frozen so re-runs compare like for like.',
  },
  {
    q: 'What happens when my trial ends?',
    a: `Nothing is charged automatically. After ${TRIAL_DAYS} days you choose a plan or carry on with Desk copy, and your deals, snapshots and runs stay where they are.`,
  },
  {
    q: 'Do I need to connect anything?',
    a: 'No. Paste the public URLs of your page and your competitors’ pages. There is no CRM, tracking script or integration to install.',
  },
  {
    q: 'What does “no decision” mean on the slip?',
    a: 'The committee walked away from every vendor. Synthetic buyers tend to be agreeable, so Foil makes walking away a real option. On the Berlin deal, all 20 committees did exactly that.',
  },
];

export default function Landing() {
  const [slip, setSlip] = useState<SlipState>('before');
  const [billing, setBilling] = useState<Billing>('monthly');
  const touched = useRef(false);

  // Flip the slip once on arrival so the stamps show what an edit does; never after the visitor touches it.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => {
      if (!touched.current) setSlip('after');
    }, 2600);
    return () => window.clearTimeout(t);
  }, []);

  const [warehouse, pricing] = AB.insert.split('\n').reduce<string[][]>((acc, line, i) => {
    if (i % 2 === 0) acc.push([line]);
    else acc[acc.length - 1].push(line);
    return acc;
  }, []);
  const tech = AB.rows[0];
  const proc = AB.rows[1];
  const [gem, groq] = RELIABILITY;

  return (
    <div className="min-h-screen bg-[#f6f7fa]">
      <SiteHeader />

      <main>
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-[1fr_minmax(0,470px)] lg:gap-14 lg:pt-20">
          <div>
            <h1 className="display text-[40px] font-extrabold leading-[1.03] text-ember-900 sm:text-[52px] xl:text-[56px]">
              See who blocks the deal, and which sentence changes their mind.
            </h1>
            <p className="mt-6 max-w-xl text-[18px] leading-relaxed text-sand-700">
              Foil routes your page past a simulated buying committee. Security, the champion, the technical evaluator, procurement and the economic buyer each stamp it, quote the line that decided it, and show you which edit moves them.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <PrimaryLink to="/start?plan=pmm">
                Start free trial <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
              <SecondaryLink to="/tour">Take the 2-minute tour</SecondaryLink>
            </div>
            <p className="mt-5 text-[13.5px] text-sand-600">
              {TRIAL_DAYS} days free, no card. Or{' '}
              <Link to="/deals/berlin" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">
                open the sample deal
              </Link>{' '}
              without signing up.
            </p>
          </div>
          <div
            onPointerDown={() => (touched.current = true)}
            onKeyDown={() => (touched.current = true)}
          >
            <RoutingSlip state={slip} onStateChange={(s) => { touched.current = true; setSlip(s); }} />
          </div>
        </section>

        {/* What the numbers rest on */}
        <section aria-label="The published experiment" className="border-t-2 border-ember-700 bg-white">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 px-5 sm:px-8 lg:grid-cols-4">
            {[
              { k: String(TOTALS.committeeRuns), v: 'committee runs in the published experiment' },
              { k: String(TOTALS.agentCalls), v: 'agent calls, every one logged' },
              { k: pct(JUDGE.gemini.agreement), v: `agreement with a PMM’s answer key, κ ${JUDGE.gemini.kappa.toFixed(2)}` },
              { k: pct(gem.quotes.p), v: 'of quotes found verbatim on the page' },
            ].map((r, i) => (
              <div key={r.v} className={'py-6 ' + (i % 2 === 1 ? 'border-l border-ember-200 pl-5 ' : 'pr-5 ') + (i >= 2 ? 'border-t border-ember-200 lg:border-t-0 ' : '') + (i === 2 ? 'lg:border-l lg:pl-5' : '')}>
                <dt className="typed text-[30px] font-bold leading-none text-ember-900">{r.k}</dt>
                <dd className="mt-2 text-[13.5px] leading-snug text-sand-600">{r.v}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Status quo */}
        <section className="border-t border-ember-200 bg-[#f6f7fa]">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,400px)_1fr]">
            <div>
              <h2 className="display text-[32px] font-bold leading-tight text-ember-900 sm:text-[38px]">Today you find out on the loss report.</h2>
              <p className="mt-5 text-[16.5px] leading-relaxed text-sand-700">
                The page ships after a polite internal review. Three months later a deal goes dark, and the win-loss call says security never found what it needed. By then the
                quarter is gone.
              </p>
            </div>
            <div className="grid gap-px overflow-hidden rounded-[2px] border border-ember-700 bg-ember-700 sm:grid-cols-2">
              <div className="bg-white p-6">
                <p className="form-title text-[13px] text-sand-600">The usual way</p>
                <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-sand-700">
                  <li>Colleagues review the copy and agree with it</li>
                  <li>Objections arrive from real buyers, one lost deal at a time</li>
                  <li>Win-loss interviews months after the decision</li>
                  <li>“Security didn’t like it”, with no line to fix</li>
                </ul>
              </div>
              <div className="bg-canary-50 p-6">
                <p className="form-title text-[13px] text-ember-800">With Foil</p>
                <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-sand-900">
                  <li>Five desks that are allowed to say no, before you publish</li>
                  <li>Every objection tied to a quote from your page</li>
                  <li>An edit tested against the same committee before it ships</li>
                  <li>The exact desk, requirement and sentence to change</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* The edit */}
        <section className="border-y border-ember-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,420px)_1fr]">
            <div>
              <h2 className="display text-[32px] font-bold leading-tight text-ember-900 sm:text-[38px]">Two paragraphs. One desk flipped, one dug in.</h2>
              <p className="mt-5 text-[16.5px] leading-relaxed text-sand-700">
                A Series B in Berlin is choosing product analytics between {VENDORS.join(', ')}. On the live pages all {BASELINE.noDecision.n} committees walked away. We added two paragraphs to {AB.vendor}’s pricing page, one for each desk that blocked, and ran the committee again.
              </p>
              <p className="mt-4 text-[14px] leading-relaxed text-sand-600">
                The added copy is hypothetical and says nothing about {AB.vendor}’s actual product. Both paragraphs went in together, so each result is the combined edit seen by that desk.
              </p>
            </div>
            <div className="space-y-5">
              {[
                { para: warehouse, desk: 'Technical evaluator', row: tech, verdict: 'approved' as const, outcome: `Blocked in ${pct(tech.before.p)} of runs, then ${pct(tech.after.p)}.` },
                { para: pricing, desk: 'Procurement', row: proc, verdict: 'blocked' as const, outcome: `Blocked in ${pct(proc.before.p)} of runs, then ${pct(proc.after.p)}. It backfired.` },
              ].map(({ para, desk, row, verdict, outcome }) => (
                <article key={desk} className="grid gap-5 rounded-[2px] border border-ember-200 bg-[#fbfcfe] p-5 sm:grid-cols-[1fr_auto] sm:p-6">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ember-700">Added for: {desk}</p>
                    <h3 className="mt-2 text-[17px] font-bold text-sand-900">{para[0]}</h3>
                    <p className="typed mt-2 text-[14px] leading-relaxed text-sand-800">{para[1]}</p>
                  </div>
                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <Stamp verdict={verdict} angle={verdict === 'approved' ? -5 : 4} />
                    <p className="max-w-[12rem] text-[13px] leading-snug text-sand-700 sm:text-right">{outcome}</p>
                    <p className="typed text-[12px] text-sand-600">{fmtP(row.p)}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-8">
          <div className="max-w-2xl">
            <h2 className="display text-[32px] font-bold leading-tight text-ember-900 sm:text-[38px]">The slip goes to every desk, in order.</h2>
            <p className="mt-4 text-[16.5px] leading-relaxed text-sand-700">
              You write a deal brief: the buyer, the budget, the status quo and four requirements, each owned by one desk. Foil does the rest the same way every time.
            </p>
          </div>
          <ol className="mt-10 grid border-l border-t border-ember-700 sm:grid-cols-2 lg:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="border-b border-r border-ember-700 bg-white p-6">
                <div className="flex items-baseline gap-3">
                  <span className="typed text-[13px] text-ember-600">Box {s.n}</span>
                  <h3 className="form-title text-[16px] text-ember-800">{s.t}</h3>
                </div>
                <p className="mt-3 text-[14.5px] leading-relaxed text-sand-700">{s.d}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Evidence */}
        <section id="evidence" className="scroll-mt-20 bg-ember-800 text-white">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,380px)_1fr]">
            <div>
              <h2 className="display text-[32px] font-bold leading-tight sm:text-[38px]">Checked before it reaches you.</h2>
              <p className="mt-4 text-[16px] leading-relaxed text-ember-100">
                A committee that agrees with everything is useless. These are the checks behind every stamp, measured over {TOTALS.committeeRuns} committee runs and {TOTALS.agentCalls} agent calls.
              </p>
              <Link to="/lab" className="mt-6 inline-flex items-center gap-2 text-[15px] font-semibold text-canary-200 underline decoration-canary-300/60 underline-offset-4 hover:text-white">
                Read the full experiment <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <dl className="grid gap-px overflow-hidden rounded-[2px] bg-ember-600 sm:grid-cols-2">
              {[
                { k: 'Judge agrees with a PMM’s answer key', v: pct(JUDGE.gemini.agreement), s: `κ ${JUDGE.gemini.kappa.toFixed(2)}. A keyword baseline scores ${pct(JUDGE.keyword.agreement)}, κ ${JUDGE.keyword.kappa.toFixed(2)}.` },
                { k: 'Same verdict on a repeat run', v: pct(JUDGE.stable), s: `Across the ${JUDGE.items} answer-key items.` },
                { k: 'Quotes found verbatim on the page', v: pct(gem.quotes.p), s: `Gemini. gpt-oss-120b: ${pct(groq.quotes.p)}. Unverified quotes are downgraded.` },
                { k: 'Agents contradicting themselves', v: pct(gem.contradictions.p), s: `Gemini. gpt-oss-120b: ${pct(groq.contradictions.p)}. Code decides, so this never changes an outcome.` },
              ].map((r) => (
                <div key={r.k} className="bg-ember-800 p-6">
                  <dt className="text-[13px] font-medium text-ember-100">{r.k}</dt>
                  <dd className="typed mt-2 text-[40px] font-bold leading-none text-white">{r.v}</dd>
                  <dd className="mt-3 text-[13px] leading-snug text-ember-200">{r.s}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Spar + limits */}
        <section className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <h2 className="display text-[28px] font-bold leading-tight text-ember-900">Before the deal: spar the positioning.</h2>
            <p className="mt-4 text-[16px] leading-relaxed text-sand-700">
              Paste one positioning statement and five buyer personas push back on it, score each part against April Dunford’s components, and suggest a rewrite. It is the fast check you run before a page is worth sending to the committee.
            </p>
            <Link to="/spars" className="mt-5 inline-flex items-center gap-2 text-[15px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 hover:text-ember-900">
              Open a sample spar <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="rounded-[2px] border border-ember-200 bg-white p-6">
            <h2 className="form-title text-[15px] text-ember-800">What Foil will not tell you</h2>
            <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-sand-700">
              <li>Whether a real deal closes. Buyers also read reviews, ask peers and talk to sales.</li>
              <li>Small effects. About 20 runs per condition only resolves big swings, and the slip says when a result is not clear.</li>
              <li>Anything a page does not say. Agents read text excerpts, not demos or calls.</li>
            </ul>
          </div>
        </section>

        {/* Pricing preview */}
        <section className="border-t border-ember-200 bg-[#f6f7fa]">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h2 className="display text-[32px] font-bold leading-tight text-ember-900 sm:text-[38px]">Start free. Pay when you route your own pages.</h2>
                <p className="mt-4 text-[16.5px] leading-relaxed text-sand-700">
                  Paid plans start with a {TRIAL_DAYS}-day trial and no card. Pay for committee runs, not seats nobody opens.
                </p>
              </div>
              <BillingToggle value={billing} onChange={setBilling} />
            </div>
            <div className="mt-10">
              <PlanGrid billing={billing} />
            </div>
            <p className="mt-5 text-[14px] text-sand-600">
              Questions about runs, seats or cancelling?{' '}
              <Link to="/pricing" className="font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">
                See full pricing
              </Link>
              .
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="border-t border-ember-200 bg-white">
          <div className="mx-auto max-w-3xl px-5 py-20 sm:px-8">
            <h2 className="display text-[28px] font-bold text-ember-900">Questions</h2>
            <div className="mt-6 divide-y divide-ember-200 border-y border-ember-200">
              {FAQ.map((f) => (
                <details key={f.q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[16px] font-semibold text-sand-900">
                    {f.q}
                    <span aria-hidden className="typed text-[18px] text-ember-600 transition-transform duration-200 group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-[15px] leading-relaxed text-sand-700">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Close */}
        <section className="bg-canary-100">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-16 sm:px-8 md:flex-row md:items-center">
            <div>
              <h2 className="display text-[30px] font-bold leading-tight text-ember-900">Find the desk that says no before the buyer does.</h2>
              <p className="mt-2 text-[16px] text-sand-800">Start with the Berlin deal, then route your own page.</p>
            </div>
            <div>
              <div className="flex flex-wrap gap-3">
                <PrimaryLink to="/start?plan=pmm">
                  Start free trial <ArrowRight className="h-4 w-4" />
                </PrimaryLink>
                <SecondaryLink to="/tour">Take the tour</SecondaryLink>
              </div>
              <p className="mt-3 text-[13.5px] text-sand-700">{TRIAL_DAYS}-day trial · no card needed · cancel anytime</p>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
