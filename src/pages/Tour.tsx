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
    <div className="min-h-screen bg-ember-900 text-white">
      <SiteHeader />
      <div>
        <motion.main variants={container} initial="hidden" animate="show" className="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
          <div className="flex items-center justify-between border-b border-ember-700 py-4 text-[13.5px]">
            <span className="font-display text-[16px] font-bold uppercase text-canary-300">Product tour · two minutes</span>
            <Link to="/" className="font-medium text-ember-200 hover:text-white">
              {INTRO.skip} <span className="ml-1 hidden border border-ember-600 px-1.5 py-0.5 text-[11px] text-ember-300 sm:inline">Esc</span>
            </Link>
          </div>

          <div className="mt-14 flex flex-col items-start gap-6 sm:flex-row sm:items-center">
            <motion.div variants={item}>
              <LogoMark size={84} />
            </motion.div>
            <div>
              <motion.h1 variants={item} className="broadcast text-[80px] leading-[0.85] sm:text-[120px]">
                {INTRO.title}
                <span className="text-canary-300">.</span>
              </motion.h1>
              <motion.p variants={item} className="display mt-3 max-w-2xl text-[28px] leading-tight text-canary-300 sm:text-[36px]">
                {INTRO.tagline}
              </motion.p>
            </div>
          </div>

          <motion.section variants={item} className="mt-14 bg-canary-300 p-6 text-ember-900 sm:p-8">
            <h2 className="form-title text-[18px]">{INTRO.what.heading}</h2>
            <p className="mt-3 max-w-3xl text-[19px] font-medium leading-relaxed">{INTRO.what.body}</p>
          </motion.section>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {[INTRO.who, INTRO.problem].map((s) => (
              <motion.section key={s.heading} variants={item} className="border-2 border-ember-600 p-6">
                <h2 className="form-title text-[18px] text-canary-300">{s.heading}</h2>
                <p className="mt-2 text-[17px] leading-relaxed text-ember-100">{s.body}</p>
              </motion.section>
            ))}
          </div>

          <motion.section variants={item} className="mt-12">
            <h2 className="display text-[36px]">{INTRO.steps.heading}</h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-3">
              {INTRO.steps.items.map((s, i) => (
                <li key={s} className="border-l-4 border-canary-300 bg-ember-800 p-6">
                  <span className="font-display text-[36px] font-extrabold leading-none text-canary-300">{String(i + 1).padStart(2, '0')}</span>
                  <p className="mt-3 text-[15.5px] leading-relaxed text-ember-100">{s}</p>
                </li>
              ))}
            </ol>
          </motion.section>

          <motion.section variants={item} className="mt-12 flex gap-4 border-2 border-canary-300 p-5 sm:p-6">
            <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-canary-300" aria-hidden />
            <div>
              <h2 className="form-title text-[18px]">{INTRO.demo.heading}</h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-ember-100">{INTRO.demo.body}</p>
            </div>
          </motion.section>

          <motion.p variants={item} className="mt-12 text-center text-[13.5px] text-ember-300">
            {INTRO.footer.prefix} ·{' '}
            <a href={INTRO.footer.url} target="_blank" rel="noreferrer" className="font-medium text-white underline-offset-4 hover:underline">
              {INTRO.footer.site}
            </a>
          </motion.p>
        </motion.main>

        <div className="sticky bottom-0 z-20 border-t-2 border-canary-300 bg-ember-900/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:px-8">
            <span className="hidden text-[14px] text-ember-200 md:block">Seen enough? The sample workspace opens without signing up.</span>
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
