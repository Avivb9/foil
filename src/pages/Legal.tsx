import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { LEGAL, privacy, terms, type LegalSection, type ProductLegal } from '../data/legal';
import { BACKGROUND } from '../lib/useRuns';
import { TEAMS } from '../logic/flags';

const PRODUCT: ProductLegal = {
  name: 'Foil',
  does: 'has five AI buyers read your web pages, so you can see who might object and why',
  content: `${TEAMS ? 'comments on shared page tests, ' : ''}deal briefs, the web pages and text you ask the AI buyers to read, copies of those pages, test results and reports`,
  processors: [
    'Google (Gemini), and where configured Groq or OpenAI: run the AI buyers. The text of your pages is sent to the model provider when you run a test, and the provider’s own terms cover how it handles that text.',
    // Named only while Foil sends these emails.
    ...(BACKGROUND || TEAMS ? [`Resend: ${[BACKGROUND && 'sends you an email when a test ends after you closed the page', TEAMS && 'sends the invites to your team'].filter(Boolean).join(', and ')}.`] : []),
  ],
  shared: TEAMS
    ? 'If you join a team, its members see your name and email. Everyone in the team can open the page tests you share, with their results and comments, and the team’s five AI buyers, including the objections you add from lost deals. Shared tests and their results are stored with the team owner’s account, and stay there when you leave. If you invite someone, we use their email address to send and check that invite.'
    : undefined,
  aiNote: 'The buyers are AI. Their answers show how a buyer might read your pages. They do not predict what any real buyer will do. Code checks each quote against the page it cites, but the judgement is the AI’s.',
};

function Doc({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  useEffect(() => {
    document.title = `${title} | Foil`;
    window.scrollTo(0, 0);
  }, [title]);
  const other = title === 'Terms of Service' ? { to: '/privacy', label: 'Privacy Policy' } : { to: '/terms', label: 'Terms of Service' };
  return (
    <div className="min-h-screen bg-[#f6f7fa]">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-5 py-14 sm:px-8">
        <p className="typed text-[13px] text-ember-700">Last updated {new Date(LEGAL.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <h1 className="mt-2 font-display text-[clamp(36px,5vw,52px)] font-extrabold leading-tight text-ember-900">{title}</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-sand-700">{intro}</p>
        <ol className="mt-10 space-y-4">
          {sections.map((s, i) => (
            <li key={s.heading} className="card px-6 py-5">
              <h2 className="flex items-baseline gap-3 text-[18px] font-bold text-sand-900">
                <span className="typed text-[13px] text-ember-500">{String(i + 1).padStart(2, '0')}</span>
                {s.heading}
              </h2>
              <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-sand-800">
                {s.body.map((b) => (
                  <p key={b}>{b}</p>
                ))}
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-10 text-[14px] text-sand-600">
          Questions? Email{' '}
          <a className="font-semibold text-ember-700 underline underline-offset-4" href={`mailto:${LEGAL.contact}`}>
            {LEGAL.contact}
          </a>
          . See also the <Link className="underline underline-offset-4" to={other.to}>{other.label}</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}

export function Terms() {
  return <Doc title="Terms of Service" intro="The agreement between you and us when you use Foil, written to be read." sections={terms(PRODUCT)} />;
}

export function Privacy() {
  return <Doc title="Privacy Policy" intro="What we collect, why, who helps us process it, and how to get it changed or deleted." sections={privacy(PRODUCT)} />;
}
