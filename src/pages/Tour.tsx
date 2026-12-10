import { motion, useReducedMotion, type Variants } from 'framer-motion';
import { ArrowRight, FlaskConical } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogoMark } from '../components/Logo';
import { PrimaryLink, SecondaryLink, SiteFooter, SiteHeader } from '../components/marketing/Site';
import { INTRO } from '../data/intro';

/**
 * The original first-run intro, kept as a public page at /tour.
 * Copy lives in src/data/intro.ts; edit it there.
 */
const EASE = [0.23, 1, 0.32, 1] as const;

export default function Tour() {
  const nav = useNavigate();
  const reduce = useReducedMotion();
  const container: Variants = { hidden: {}, show: { transition: { staggerChildren: reduce ? 0 : 0.06 } } };
  const item: Variants = reduce
    ? { hidden: { opacity: 1 }, show: { opacity: 1 } }
    : { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } } };

  useEffect(() => {
    document.title = 'Product tour | Foil';
    window.scrollTo({ top: 0 });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') nav('/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nav]);

  return (
    <div className="min-h-screen bg-[#f6f7fa]">
      <SiteHeader />
      <div>
        <motion.main variants={container} initial="hidden" animate="show" className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <div className="flex items-center justify-between border-b border-ember-200 py-4 text-[13.5px]">
            <span className="typed text-ember-700">Product tour · two minutes</span>
            <Link to="/" className="font-medium text-sand-600 hover:text-ember-800">
              {INTRO.skip} <span className="ml-1 hidden rounded-[2px] border border-ember-200 px-1.5 py-0.5 text-[11px] text-sand-500 sm:inline">Esc</span>
            </Link>
          </div>

          <div className="mt-14 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            <motion.div variants={item}>
              <LogoMark size={84} />
            </motion.div>
            <div>
              <motion.h1 variants={item} className="display text-[72px] font-extrabold leading-[0.9] text-ember-900 sm:text-[96px]">
                {INTRO.title}
                <span className="text-stamp-red">.</span>
              </motion.h1>
              <motion.p variants={item} className="display mt-3 max-w-2xl text-[26px] font-bold leading-tight text-ember-700 sm:text-[32px]">
                {INTRO.tagline}
              </motion.p>
            </div>
          </div>

          <motion.section variants={item} className="mt-14 rounded-[2px] border border-ember-700 bg-canary-50 p-6 sm:p-8">
            <h2 className="form-title text-[13px] text-ember-800">{INTRO.what.heading}</h2>
            <p className="mt-3 max-w-3xl text-[19px] leading-relaxed text-sand-900">{INTRO.what.body}</p>
          </motion.section>

          <div className="mt-px grid gap-px overflow-hidden rounded-[2px] border border-ember-200 bg-ember-200 md:grid-cols-2">
            {[INTRO.who, INTRO.problem].map((s) => (
              <motion.section key={s.heading} variants={item} className="bg-white p-6">
                <h2 className="form-title text-[13px] text-ember-800">{s.heading}</h2>
                <p className="mt-2 text-[17px] leading-relaxed text-sand-800">{s.body}</p>
              </motion.section>
            ))}
          </div>

          <motion.section variants={item} className="mt-12">
            <h2 className="form-title text-[13px] text-ember-800">{INTRO.steps.heading}</h2>
            <ol className="mt-4 grid border-l border-t border-ember-700 md:grid-cols-3">
              {INTRO.steps.items.map((s, i) => (
                <li key={s} className="border-b border-r border-ember-700 bg-white p-6">
                  <span className="typed text-[13px] text-ember-600">Box {i + 1}</span>
                  <p className="mt-3 text-[15.5px] leading-relaxed text-sand-800">{s}</p>
                </li>
              ))}
            </ol>
          </motion.section>

          <motion.section variants={item} className="mt-12 flex gap-4 rounded-[2px] border border-canary-400 bg-canary-100 p-5 sm:p-6">
            <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-ember-700" aria-hidden />
            <div>
              <h2 className="form-title text-[13px] text-ember-800">{INTRO.demo.heading}</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-sand-800">{INTRO.demo.body}</p>
            </div>
          </motion.section>

          <motion.p variants={item} className="mt-12 text-center text-[13.5px] text-sand-600">
            {INTRO.footer.prefix} ·{' '}
            <a href={INTRO.footer.url} target="_blank" rel="noreferrer" className="font-medium text-ember-700 underline-offset-4 hover:underline">
              {INTRO.footer.site}
            </a>
          </motion.p>
        </motion.main>

        <div className="sticky bottom-0 z-20 border-t-2 border-ember-700 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
            <span className="hidden text-[13.5px] text-sand-600 md:block">Seen enough? The sample workspace opens without signing up.</span>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <SecondaryLink to="/deals/berlin" className="px-3 sm:px-5">
                {INTRO.cta}
              </SecondaryLink>
              <PrimaryLink to="/start?plan=pmm" className="px-3 sm:px-5">
                Start free trial <ArrowRight className="h-4 w-4" />
              </PrimaryLink>
            </div>
          </div>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
