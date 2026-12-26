import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PrimaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { PAGE_TEXT } from '../data/pageText';
import { TRIAL_DAYS } from '../data/pricing';
import { useTestLink } from '../lib/testLink';
import { CHARGE, TEAMS, TEAM_PEOPLE, TEAM_TESTS } from '../logic/flags';

const CONTACT = 'hello@avivbraun.com';
const MAKER = 'https://avivbraun.com/?utm_source=foil&utm_medium=referral&utm_campaign=foil&utm_content=about';
const A = 'font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 hover:decoration-ember-700';

function Page({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Foil`;
    window.scrollTo(0, 0);
  }, [title]);
  return (
    <div className="min-h-screen bg-[#f6f7fa]">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="text-balance font-display text-[40px] font-extrabold leading-[1.04] text-ember-900 sm:text-[52px]">{title}</h1>
        <p className="mt-4 max-w-[60ch] text-[18px] leading-relaxed text-sand-800">{intro}</p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="font-display text-[28px] font-extrabold leading-tight text-ember-900">{title}</h2>
      <div className="mt-3 max-w-[65ch] space-y-4 text-[17px] leading-relaxed text-sand-800">{children}</div>
    </section>
  );
}

export function About() {
  const testLink = useTestLink();
  return (
    <Page title="About Foil" intro="Foil shows B2B marketers who would say no to their page, and what to fix first.">
      <Part title="Why it exists">
        <p>A page rarely loses a deal because everyone dislikes it. It loses because one person could not find the answer they needed. Often that person never tells you.</p>
        <p>Foil gives your page to five AI buyers. Each one checks different needs. You see who blocks, how often, and the sentence they stopped at. If no sentence answers their need, Foil tells you that instead.</p>
      </Part>
      <Part title="What it cannot do">
        <p>Foil does not predict whether you will win a deal. AI buyers are not real people. They read only the pages you give them, and a real buyer also asks colleagues, reads reviews and talks to sales.</p>
        <p>Use it to find weak spots before you publish. Then talk to customers.</p>
      </Part>
      <Part title="How it was checked">
        <p>
          Before building the product we ran an experiment on three real pricing pages. The method, the data and the parts that did not work are all public. <Link to="/lab" className={A}>Read the Berlin experiment</Link>.
        </p>
      </Part>
      <Part title="Who makes it">
        <p>
          <a href={MAKER} className={A}>Aviv Braun</a>, a product marketer, builds and runs Foil. Questions and complaints go straight to <a href={`mailto:${CONTACT}`} className={A}>{CONTACT}</a>.
        </p>
      </Part>
      <div className="mt-12"><PrimaryLink to={testLink} className="ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300">Test my page</PrimaryLink></div>
    </Page>
  );
}

const FAQ: { group: string; items: [string, ReactNode][] }[] = [
  {
    group: 'Your first test',
    items: [
      ['How do I test a page?', <>Choose Test my page and paste the address. Foil reads it and drafts the buyer and their needs. Fix what is wrong, then ask the buyers.</>],
      ['Can I write the brief myself?', <>Yes. Choose Write the brief myself under the address field. You can also change a draft at any time.</>],
      ['What is a quick read?', <>Three runs, to show who is likely to say no. It is an early read, not a result. The full test takes it to 20 runs.</>],
      ['Which page should I use?', <>One that a buyer reads before a decision. Pricing and product pages give the clearest answers.</>],
      ['What is a run?', <>One run is all five AI buyers reading your pages once. Answers vary, so one run proves little. Each time Foil drafts something for you, that also counts as one run.</>],
      ['How do I write a good need?', <>Write it the way the buyer would say it, such as “Our data must stay in the EU”. Keep one need to one line. <Link to="/deals/berlin?tab=brief" className={A}>See the example brief</Link>.</>],
    ],
  },
  {
    group: 'Reading a result',
    items: [
      ['What does “blocks” mean?', <>The buyer who checks that need could not confirm it on your page. The page either fails the need or leaves it unclear.</>],
      ['What does “no vendor chosen” mean?', <>The buyers did not agree on anyone. This is a common result, and usually means every page left something open.</>],
      ['Can I trust the quotes?', <>Code checks every quote against the page. If the words are not there, the answer counts as unclear.</>],
      ['How do I see every answer?', <>Open the Evidence tab on a page test. It lists what each buyer said in every run, with the quote and whether Foil found it on the page. Under “How we know” you can download all of it as CSV or JSON.</>],
      ['Are the AI buyers easy to fool?', <>You can check. Under “How we know”, Foil adds a paragraph that names the need and answers nothing. If a buyer stops blocking after that, they react to words, not answers, and you should be careful with that need.</>],
      ['How do I test a change?', <>Under the result, write the new paragraph and choose Test this edit. The buyers read your page with it, five times. Your live page does not change.</>],
      ['What do “Clear change” and “Too close to call” mean?', <>Answers vary from run to run, so a small difference can be luck. “Clear change” means luck alone would rarely do this. “Too close to call” means it could, so do not count on it.</>],
      ['I published the change. Now what?', <>Choose “I published a change” on the test. Foil reads your page again and the buyers judge the new copy. If the words are the same as before, Foil keeps the earlier runs.</>],
    ],
  },
  {
    group: 'Buyers, positioning and reports',
    items: [
      ['Can I change the buyers?', <>Yes. Open <Link to="/buyers" className={A}>Buyers</Link> and say who they are, what they care about and what makes them say no. The same five read every page test and every positioning statement. A result always shows which version of a buyer gave it.</>],
      ['A prospect said no for a reason Foil did not find', <>Add it as an objection from a lost deal on the Buyers page. That buyer then looks for the answer on every page you test.</>],
      ['Who reads a positioning statement?', <>Two kinds of readers. The quick check follows written rules, so the same words always get the same score. Then you can ask your five AI buyers, who say in their own words where they would stop. Each time they read it counts as one run.</>],
      ['How do I share a result?', <>Choose Share on a page test, or open a report. The link opens for anyone, without an account.</>],
      ['Can I take a shared link back?', <>No. The report travels inside the link, and Foil keeps no copy of it. Send it only to people who may see the result.</>],
    ],
  },
  ...(TEAMS
    ? [
        {
          group: 'Working as a team',
          items: [
            ['How do I invite someone?', <>Create the team under <Link to="/settings/team" className={A}>Settings, Team</Link>, then enter their email address. You also get a link to send yourself. They need a free account, not a plan of their own. A team holds up to {TEAM_PEOPLE} people.</>],
            ['Who sees my page tests?', <>Only you, until you choose Share with your team on a test. A team shares up to {TEAM_TESTS} tests. The person who shared a test, or the team owner, can make it private again.</>],
            ['What if two of us change the same test?', <>Changes to different parts are put together. If you both change the same line, the last one saved stays, and Foil shows that person the other version under the bell, so nothing is lost.</>],
            ['How do comments work?', <>Choose Comment next to an objection, or write under the result. Your teammates see a note under the bell. Foil does not send comments by email.</>],
            ['What happens when someone leaves?', <>Shared tests leave their list. Tests that were theirs before they shared them stay with them, and with the team.</>],
          ] as [string, ReactNode][],
        },
      ]
    : []),
  {
    group: 'When something goes wrong',
    items: [
      ['Foil could not read my page', <>The page must be public. Pages behind a login, and pages that load their text late, may come back empty. Try another page on your site.</>],
      ['A run failed', <>Failed runs and failed drafts do not count against your plan. Wait a minute and try again.</>],
      ['I did not get the email to confirm my account', <>Check your spam folder. Then sign in with your password and choose Send the link again. Still nothing? Write to <a href={`mailto:${CONTACT}`} className={A}>{CONTACT}</a>.</>],
    ],
  },
  {
    group: 'Plans and your data',
    items: [
      ['What happens after the free trial?', <>After {TRIAL_DAYS} days your account moves to Free. You keep your work, and you pay nothing unless you choose a plan. <Link to="/pricing" className={A}>See pricing</Link>.</>],
      ['Where do my pages go?', <>{PAGE_TEXT} <Link to="/privacy" className={A}>The privacy policy</Link> names each provider.</>],
      ['How do I delete my account?', <>Write to <a href={`mailto:${CONTACT}`} className={A}>{CONTACT}</a> from the address you signed up with.</>],
    ],
  },
];

export function Help() {
  return (
    <Page title="Help" intro={<>Short answers to common questions. If yours is missing, write to <a href={`mailto:${CONTACT}`} className={A}>{CONTACT}</a>.</>}>
      {FAQ.map((g) => (
        <section key={g.group} className="mt-12">
          <h2 className="font-display text-[28px] font-extrabold leading-tight text-ember-900">{g.group}</h2>
          <dl className="mt-3 divide-y divide-ember-200 border-y border-ember-200">
            {g.items.map(([q, a]) => (
              <div key={q} className="py-5">
                <dt className="text-[18px] font-bold text-sand-900">{q}</dt>
                <dd className="mt-1.5 max-w-[65ch] text-[17px] leading-relaxed text-sand-800">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Page>
  );
}

const CHANGES: { date: string; items: string[] }[] = [
  {
    date: '26 December 2026',
    items: [
      ...(TEAMS
        ? [
            'Teams. Invite people by email, and work on the same page tests with one plan and one set of buyers.',
            'Comments on a result, and on each objection.',
            'If two people change the same test at once, Foil puts the changes together.',
          ]
        : []),
      ...(CHARGE ? ['Deleting a page test also deletes its page copies and every run on our server.'] : []),
      'When a trial or a plan ends, your results stay. You can still read and share them.',
      'The billing page shows the date of your first charge, and what a yearly plan costs in one payment.',
      'A new positioning check keeps the strictness you picked when you press Enter.',
    ],
  },
  {
    date: '25 December 2026',
    items: [
      'Change the five AI buyers, or add an objection from a lost deal. Your next page test uses them, and shows each answer before and after.',
      'The same AI buyers now read positioning statements.',
      'Evidence tab: every answer and every quote, for each buyer and each run.',
      'Reports for page tests, and share links that open for anyone without an account.',
      'A check for buyers who are fooled by empty words, and all answers as CSV or JSON, under “How we know”.',
      'Test an edit before you publish it. Write a new paragraph, and the same buyers read your page with it and without it.',
      'Before and after: two numbers, and whether the change is clear or could be luck.',
      'Foil can draft the new paragraph. It leaves a gap where your page does not give the fact.',
      'Start a test with one page address. Foil drafts the buyer and what they need, and you check it.',
      'Quick read: three runs that show who is likely to say no, before you run the full test.',
      'Each result has a “How we know” section with the method.',
      'You can edit a page test after you save it. Undo the edit, and the earlier runs count again.',
      'After you change a page, the result names the buyer whose answer moved most.',
      'The list of page tests shows the latest answer for each page.',
      'Failed runs are tried once more, never counted, and the test shows how many runs you have left.',
      'Work you start before signing in is added to your account when you sign in.',
      'The example shows the sentence each buyer stopped at.',
      'New accounts start empty. The example sits in its own section.',
      'The result page now opens with who blocks your page, and why.',
      'Plain words across the site and the app.',
      'Removed settings that did nothing yet: Slack, email alerts and teammate invites.',
      'Added this page, Help and About.',
    ],
  },
  { date: '11 December 2026', items: ['New prices: $10 a month for Solo, 20% off when paid yearly.', 'New look for the site and the app.'] },
  { date: '10 December 2026', items: ['Accounts, and tests on your own pages.', 'Terms and privacy policy.'] },
  { date: '20 November 2026', items: ['Published the Berlin experiment, with its method and data.'] },
];

export function Changelog() {
  return (
    <Page title="What’s new" intro="Changes to Foil, newest first.">
      {CHANGES.map((c) => (
        <section key={c.date} className="mt-10 border-t border-ember-200 pt-6">
          <h2 className="font-display text-[24px] font-bold leading-tight text-ember-900">{c.date}</h2>
          <ul className="mt-3 max-w-[65ch] list-disc space-y-2 pl-5 text-[17px] leading-relaxed text-sand-800">
            {c.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </section>
      ))}
    </Page>
  );
}
