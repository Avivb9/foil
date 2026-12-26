import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AB, REQ_SHORT, ROLE } from '../../data/committee';
import { ADDED, PAGES_READ, example } from '../../data/example';
import { TRIAL_DAYS } from '../../data/pricing';
import { countAddress, useCloud } from '../../lib/cloud';
import { normalisePage, saveFirstPage } from '../../logic/firstPage';
import { kOfN } from '../../logic/pageTest';
import { RedCard, RunMarks } from '../result/PageResult';
import { cx } from '../ui';

function PageForm() {
  const nav = useNavigate();
  const signedIn = useCloud((s) => !!s.session && !!s.account);
  const [value, setValue] = useState('');
  const [err, setErr] = useState(false);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const url = normalisePage(value);
    if (!url) {
      setErr(true);
      e.currentTarget.querySelector('input')?.focus();
      return;
    }
    saveFirstPage(url);
    if (!signedIn) countAddress();
    nav(signedIn ? '/deals/new' : '/start?plan=pmm');
  };

  return (
    <form onSubmit={submit} noValidate className="mt-8 max-w-[36rem]">
      <label htmlFor="hero-page" className="text-[15px] font-semibold text-white">
        Your page address
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="hero-page"
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="url"
          placeholder="yourcompany.com/pricing"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErr(false);
          }}
          aria-invalid={err}
          aria-describedby={err ? 'hero-page-err' : 'hero-page-hint'}
          className={cx('h-14 w-full min-w-0 shrink-0 border-2 bg-white px-4 text-[18px] text-ember-900 sm:w-auto sm:flex-1 sm:shrink placeholder:text-sand-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-canary-300 focus-visible:ring-offset-0', err ? 'border-red-500' : 'border-white')}
        />
        <button type="submit" className="press inline-flex h-14 shrink-0 items-center justify-center gap-2 bg-canary-300 px-6 font-display text-[22px] font-bold text-ember-900 hover:bg-white">
          Test my page <ArrowRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {err && (
        <p id="hero-page-err" role="alert" className="mt-2 text-[15px] font-medium text-red-300">
          Enter a public web address, like yourcompany.com/pricing.
        </p>
      )}
      <p id="hero-page-hint" className="mt-3 text-[15px] text-ember-200">
        {signedIn ? 'Foil drafts the buyer and their needs next. You check them first.' : `You create an account next. ${TRIAL_DAYS} days free, no card.`}
      </p>
    </form>
  );
}

/** One finding from the labelled example: who blocked, what they needed, the line added, what changed. */
function ExampleCard() {
  const buyer = (v: 'before' | 'after', id: string) => example(v).buyers.find((b) => b.id === id)!;
  const find = (v: 'before' | 'after', id: string) => buyer(v, id).blocked;
  const id = 'technical_evaluator';
  const quote = buyer('before', id).needs[0].quote!;
  const before = find('before', id);
  const after = find('after', id);
  const procBefore = find('before', 'procurement');
  const procAfter = find('after', 'procurement');
  return (
    <section aria-labelledby="hero-example" className="bg-white text-sand-900">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-ember-200 px-5 py-3.5 sm:px-6">
        <h2 id="hero-example" className="text-[15px] font-semibold">Example result</h2>
        <p className="text-[14px] text-sand-600">{AB.vendor}’s pages, read for a company in Berlin</p>
      </div>
      <div className="px-5 py-5 sm:px-6">
        <p className="font-display text-[30px] font-extrabold leading-[1.05] text-ember-900">{ROLE[id]}</p>
        <p className="mt-1.5 flex items-center gap-2 text-[17px] font-semibold text-red-600">
          <RedCard /> Blocks in {kOfN(before)} runs
        </p>
        <div className="mt-3">
          <RunMarks tally={before} />
        </div>
        <p className="mt-3 text-[16px]">
          <span className="text-sand-600">Needs: </span>
          <span className="font-semibold">{REQ_SHORT.M3}</span>
        </p>

        <p className="mt-5 text-[14px] text-sand-600">The sentence they stopped at</p>
        <p className="mt-1 text-[16px] leading-relaxed">
          <q>{quote.text}</q>
          <span className="mt-0.5 block text-[14px] text-sand-600">{quote.url!.replace('https://', '')}, read {PAGES_READ}</span>
        </p>

        <p className="mt-5 text-[14px] text-sand-600">Text added for the test</p>
        <p className="mt-1 text-[16px] leading-relaxed">
          <span className="bg-canary-200 box-decoration-clone px-1 py-0.5">{ADDED.warehouse.text.split('. ')[0]}.</span>
        </p>

        <p className="mt-5 text-[17px] font-semibold">Now blocks in {kOfN(after)} runs</p>
        <div className="mt-2">
          <RunMarks tally={after} />
        </div>
      </div>
      <p className="border-t border-ember-200 px-5 py-4 text-[14.5px] leading-relaxed text-sand-700 sm:px-6">
        Not every edit works. A second paragraph, about pricing, did not win over procurement: {kOfN(procBefore)} runs blocked before, {kOfN(procAfter)} after. The added text is made up and says nothing about {AB.vendor}’s real product.
      </p>
    </section>
  );
}

export function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-center lg:gap-14 lg:pb-20 lg:pt-14">
      <div>
        <h1 className="text-balance font-display text-[clamp(42px,5.4vw,72px)] font-extrabold leading-[0.98]">
          Find out who will say no to your page, and what to fix first.
        </h1>
        <p className="mt-6 max-w-[34rem] text-[18px] leading-relaxed text-ember-100 sm:text-[19px]">
          Five AI buyers, from security to procurement, read your page. You see who objects, the sentence behind it, and whether your rewrite changes their mind.
        </p>
        <PageForm />
        <p className="mt-5 text-[16px]">
          <Link to="/deals/berlin" className="inline-flex items-center gap-2 py-2 font-semibold text-white underline decoration-canary-300 decoration-2 hover:text-canary-300">
            See a finished example
          </Link>
        </p>
      </div>
      <ExampleCard />
    </section>
  );
}
