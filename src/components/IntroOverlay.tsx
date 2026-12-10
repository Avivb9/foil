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
            className="w-full max-w-[560px] rounded-[2px] bg-canary-50 text-sand-900 shadow-lift"
          >
            <div className="border-b-2 border-ember-700 px-6 pb-4 pt-5 sm:px-8">
              <div className="flex items-center justify-between">
                <p className="form-title text-[14px] text-ember-800">Memo</p>
                <LogoMark size={26} />
              </div>
              <dl className="mt-3 grid grid-cols-[3.5rem_1fr] gap-y-1 text-[13px]">
                <dt className="font-semibold uppercase tracking-[0.06em] text-ember-700">To</dt>
                <dd className="typed">{signup?.name || 'You'}{signup?.company ? `, ${signup.company}` : ''}</dd>
                <dt className="font-semibold uppercase tracking-[0.06em] text-ember-700">Re</dt>
                <dd className="typed">Your first deal is on the desk</dd>
              </dl>
            </div>
            <div className="px-6 py-6 sm:px-8">
              <h2 id="welcome-title" className="display text-[26px] font-bold leading-tight text-ember-900">
                {first ? `${first}, start with the Berlin deal.` : 'Start with the Berlin deal.'}
              </h2>
              <p className="mt-2 text-[15px] leading-relaxed text-sand-700">
                It is a real experiment: five desks, three analytics vendors, 47 committee runs. Four stops show you how to read it, and the same steps work on your own pages.
              </p>
              <ol className="mt-5 divide-y divide-ember-200 border-y border-ember-200">
                {GUIDE.map((g, i) => (
                  <li key={g.id} className="grid grid-cols-[1.75rem_1fr] gap-2 py-3">
                    <span className="typed text-[14px] text-ember-600">{i + 1}.</span>
                    <span>
                      <span className="block text-[14.5px] font-semibold text-sand-900">{g.title}</span>
                      <span className="block text-[13px] text-sand-600">{g.hint}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button onClick={closeIntro} className="press h-11 rounded-[3px] px-4 text-[14.5px] font-semibold text-ember-700 hover:bg-ember-50">
                  I’ll look around first
                </button>
                <button
                  ref={primary}
                  onClick={() => {
                    closeIntro();
                    nav(GUIDE[0].to);
                  }}
                  className="press inline-flex h-11 items-center justify-center gap-2 rounded-[3px] bg-ember-700 px-5 text-[14.5px] font-semibold text-white hover:bg-ember-800"
                >
                  Read the routing slip <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
