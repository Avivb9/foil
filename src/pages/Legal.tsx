import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../components/marketing/Site';
import { LEGAL, privacy, terms, type LegalSection, type ProductLegal } from '../data/legal';

const PRODUCT: ProductLegal = {
  name: 'Foil',
  does: 'simulates a B2B buying committee reading your web pages, so you can see who objects and why before real buyers do',
  content: 'deal briefs, the web pages and copy you ask the committee to read, frozen page snapshots, committee results and reports',
  processors: [
    'Google (Gemini), and where configured Groq or OpenAI: run the simulated committee members on the pages you submit. Submitted pages are sent to the model provider for that run only.',
  ],
  aiNote: 'Committee members are AI personas. Their reactions are a rehearsal of how a buying committee might read your pages, not a forecast of what any real buyer will do. Each quote is checked against the page it cites, but the judgement is simulated.',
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
        <h1 className="display mt-2 text-[clamp(34px,5vw,48px)] font-bold leading-tight text-ember-900">{title}</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-sand-700">{intro}</p>
        <ol className="mt-10 space-y-4">
          {sections.map((s, i) => (
            <li key={s.heading} className="card px-6 py-5">
              <h2 className="form-title flex items-baseline gap-3 text-[15px] text-ember-800">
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
