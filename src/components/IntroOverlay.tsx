import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { GUIDE, useOnboarding } from '../store/onboarding';
import { useUI } from '../store/ui';
import { LogoMark } from './Logo';

/** First-run welcome memo. Opens once after signup; reopen any time from "Getting started". */
export function IntroOverlay() {
  const { introOpen, closeIntro } = useUI();
  const signup = useOnboarding((s) => s.signup);
  const nav = useNavigate();
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!introOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeIntro();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = window.setTimeout(() => primary.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      window.clearTimeout(t);
    };
  }, [introOpen, closeIntro]);

  const first = signup?.name.split(' ')[0];

  return (
    <AnimatePresence>
      {introOpen && (
        <motion.div
          key="welcome"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={{ duration: 0.2 }}
          className="no-print fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-ember-900/45 px-4 py-10 sm:items-center"
          onMouseDown={(e) => e.target === e.currentTarget && closeIntro()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            initial={{ opacity: 0, transform: 'translateY(12px) scale(0.98)' }}
            animate={{ opacity: 1, transform: 'translateY(0px) scale(1)' }}
            exit={{ opacity: 0, transform: 'translateY(6px) scale(0.99)' }}
            transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
            className="w-full max-w-[580px] overflow-hidden border-t-[6px] border-canary-300 bg-white text-sand-900 shadow-lift"
          >
            <div className="bg-ember-900 px-6 pb-5 pt-5 text-white sm:px-8">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-display text-[15px] font-extrabold uppercase italic">
                  <span className="bg-red-500 px-2 py-0.5">Pre-match</span>
                  <span className="text-ember-200">Briefing for {signup?.name || 'you'}{signup?.company ? `, ${signup.company}` : ''}</span>
                </p>
                <LogoMark size={26} />
              </div>
              <h2 id="welcome-title" className="broadcast mt-4 text-[44px] leading-[0.88]">
                {first ? `${first}, the sample match` : 'The sample match'}
                <span className="block text-canary-300">is ready to watch.</span>
              </h2>
            </div>
            <div className="px-6 py-6 sm:px-8">
              <p className="text-[15px] leading-relaxed text-sand-700">
                A real experiment: five players, three analytics vendors, one Berlin deal. Four stops show you how to read it, and the same steps work on your own pages.
              </p>
              <ol className="mt-5 divide-y divide-ember-100 border-y border-ember-100">
                {GUIDE.map((g, i) => (
                  <li key={g.id} className="grid grid-cols-[2.25rem_1fr] gap-2 py-3">
                    <span className="font-display text-[22px] font-extrabold leading-none text-ember-900">{String(i + 1).padStart(2, '0')}</span>
                    <span>
                      <span className="block text-[14.5px] font-semibold text-sand-900">{g.title}</span>
                      <span className="block text-[13px] text-sand-600">{g.hint}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button onClick={closeIntro} className="press h-12 px-4 text-[15px] font-semibold text-ember-700 hover:bg-ember-50">
                  I’ll look around first
                </button>
                <button
                  ref={primary}
                  onClick={() => {
                    closeIntro();
                    nav(GUIDE[0].to);
                  }}
                  className="press inline-flex h-12 items-center justify-center gap-2 bg-canary-300 px-6 font-display text-[20px] font-extrabold uppercase text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300"
                >
                  Watch the match <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
