import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { GUIDE, useOnboarding } from '../store/onboarding';
import { useUI } from '../store/ui';
import { useCloud } from '../lib/cloud';
import { LogoMark } from './Logo';
import { useDialogFocus } from './ui';

/** First-run welcome. Opens once after signup; reopen any time from "Getting started". */
export function IntroOverlay() {
  const { introOpen, closeIntro } = useUI();
  const signup = useOnboarding((s) => s.signup);
  const nav = useNavigate();
  const account = useCloud((s) => s.account);
  const box = useRef<HTMLDivElement>(null);
  useDialogFocus(box, introOpen, closeIntro);

  useEffect(() => {
    if (!introOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [introOpen]);

  const first = (account?.name || signup?.name)?.split(' ')[0];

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
            ref={box}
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
                <p className="text-[14px] font-semibold text-canary-300">Get started</p>
                <LogoMark size={26} />
              </div>
              <h2 id="welcome-title" className="mt-3 text-balance font-display text-[36px] font-extrabold leading-[1.02] sm:text-[42px]">
                {first ? `${first}, find out who says no to your page.` : 'Find out who says no to your page.'}
              </h2>
            </div>
            <div className="px-6 py-6 sm:px-8">
              <p className="text-[15px] leading-relaxed text-sand-700">
                Five AI buyers read a page and tell you what stops them. Start with a finished example: a real pricing page, read before and after two paragraphs were added.
              </p>
              <ol className="mt-5 divide-y divide-ember-100 border-y border-ember-100">
                {GUIDE.map((g, i) => (
                  <li key={g.id} className="grid grid-cols-[2.25rem_1fr] gap-2 py-3">
                    <span className="font-display text-[22px] font-extrabold leading-none text-ember-900">{i + 1}</span>
                    <span>
                      <span className="block text-[14.5px] font-semibold text-sand-900">{g.title}</span>
                      <span className="block text-[13px] text-sand-600">{g.hint}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button onClick={closeIntro} className="press h-12 px-4 text-[15px] font-semibold text-ember-700 hover:bg-ember-50">
                  Look around first
                </button>
                <button
                  data-autofocus
                  onClick={() => {
                    closeIntro();
                    nav(GUIDE[0].to);
                  }}
                  className="press inline-flex h-12 items-center justify-center gap-2 bg-canary-300 px-6 font-display text-[20px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300"
                >
                  See the example <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
