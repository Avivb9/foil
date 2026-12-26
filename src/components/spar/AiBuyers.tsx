import { Loader2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { panelKey, unsaid } from '../../../api/_lib/buyers';
import { gaps } from '../../../api/_lib/edit';
import { ROLE } from '../../data/committee';
import { TYPED_TEXT } from '../../data/pageText';
import { runLimit } from '../../../api/_lib/plans';
import { ApiError, api, usageThisMonth, useCloud } from '../../lib/cloud';
import { isEarly, kOfN } from '../../logic/pageTest';
import { readStatementResult } from '../../logic/statement';
import type { Spar, StatementRead } from '../../logic/types';
import { useApp } from '../../store/app';
import { ACTION, ACTION_QUIET, LINK } from '../result/actions';
import { Answers } from './Answers';
import { cx } from '../ui';

const FIRST = 3;
const MORE = 7;

/** The same five AI buyers as in a page test, reading the statement. */
export function AiBuyers({ spar, statement }: { spar: Spar; statement: string }) {
  const { ready, session, account } = useCloud();
  const panel = useApp((s) => s.panel);
  const addRead = useApp((s) => s.addRead);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [err, setErr] = useState('');
  const [used, setUsed] = useState<number | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const canRun = !!account && account.effective !== 'free';
  const limit = runLimit(account);
  useEffect(() => {
    if (canRun) usageThisMonth().then((n) => alive.current && setUsed(n)).catch(() => undefined);
  }, [canRun]);

  const key = panelKey(panel);
  const r = useMemo(() => readStatementResult(spar.reads ?? [], { statement, buyers: key }), [spar.reads, statement, key]);
  const n = r.reads.length;
  const top = r.buyers[0];
  const left = used === null ? null : Math.max(0, limit - used);
  const holes = gaps(statement).length;

  const ask = async (count: number) => {
    if (statement.trim().length < 20) return setErr('Fill in at least two of the five parts first.');
    if (holes) return setErr('Fill in the gaps in square brackets first. The buyers would judge them as part of the statement.');
    setErr('');
    setProgress({ done: 0, of: count });
    for (let i = 0; i < count; i++) {
      try {
        const a = await api<{ answers: StatementRead['answers']; model: string; used: number }>('/api/runs/statement', { company: spar.company, statement, buyers: unsaid(panel) });
        // Saved even when the reader has moved on, since it was counted.
        addRead(spar.id, { at: new Date().toISOString(), statement, buyers: key, model: a.model, answers: a.answers });
        if (!alive.current) return;
        setUsed(a.used);
        setProgress({ done: i + 1, of: count });
      } catch (e) {
        if (!alive.current) return;
        setErr(e instanceof ApiError || e instanceof Error ? e.message : 'The buyers did not answer. Try again in a minute.');
        break;
      }
    }
    setProgress(null);
    requestAnimationFrame(() => document.getElementById('ai-title')?.focus());
  };

  if (!ready) return null;
  if (!canRun && !n)
    return (
      <section className="border border-canary-400 bg-canary-50 p-5 sm:p-6">
        <h2 className="text-[19px] font-bold text-sand-900">Hear it from your five AI buyers</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-sand-800">
          The quick check follows written rules. Your AI buyers read the statement and say where they would stop, in their own words. They are the same five that read your page tests. {session ? 'This needs a trial or a paid plan.' : 'This needs an account.'}
        </p>
        <Link to={session ? '/settings/billing' : '/start?plan=pmm'} className={cx(ACTION, 'mt-4')}>{session ? 'Choose a plan' : 'Create your account'}</Link>
      </section>
    );

  const busy = !!progress;
  const off = busy || left === 0 || !canRun;
  return (
    <section aria-labelledby="ai-title" className="border border-ember-200 bg-white">
      <div className="px-5 py-6 sm:px-6">
        <h2 id="ai-title" tabIndex={-1} className="max-w-[30ch] text-balance font-display text-[28px] font-extrabold leading-tight text-ember-900 focus-visible:ring-0 focus-visible:ring-offset-0">
          {!n ? 'Ask your five AI buyers' : top.stops.k ? `${ROLE[top.id] ?? top.id} stops reading in ${kOfN(top.stops)} ${n === 1 ? 'read' : 'reads'}.` : `No buyer stops reading in ${n === 1 ? 'this read' : `these ${n} reads`}.`}
        </h2>
        {n > 0 && isEarly(n) && !r.dated && <p className="mt-3 inline-block bg-canary-200 px-2 py-1 text-[15px] font-semibold text-ember-900">Early read, not a result. {n} {n === 1 ? 'read' : 'reads'} so far.</p>}
        {!n && (
          <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-sand-800">
            They are the same five that read your page tests. Each one says whether they would read on, and which words decided it. {FIRST} reads use {FIRST} of your monthly runs.
          </p>
        )}
        {r.dated && !busy && (
          <p role="status" className="mt-3 max-w-[62ch] border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[16px] text-sand-900">
            {r.dated === 'statement' ? 'You changed the statement after these answers.' : 'The buyers changed after these answers.'} Ask again to see what changes.
          </p>
        )}
        {err && <p role="alert" className="mt-3 border-l-4 border-red-500 bg-red-50 px-4 py-3 text-[15.5px] text-red-700">{err}</p>}
        {busy && (
          <p role="status" className="mt-4 flex items-center gap-3 text-[16px] font-semibold text-sand-900">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> The buyers are reading. {Math.min(progress.done + 1, progress.of)} of {progress.of}
          </p>
        )}
        {!busy && (!n || r.dated) && (
          <button type="button" className={cx(ACTION, 'mt-5')} disabled={off} onClick={() => void ask(FIRST)}>{n ? 'Ask the buyers again' : 'Ask the buyers'}</button>
        )}
        {!n && TYPED_TEXT && <p className="mt-3 max-w-[62ch] text-[14.5px] text-sand-700">{TYPED_TEXT}</p>}
        {!canRun && <p className="mt-3 max-w-[62ch] border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[15.5px] text-sand-900">These answers stay here. To ask again you need a trial or a paid plan. <Link to="/settings/billing" className={LINK}>Choose a plan</Link></p>}
        {canRun && left === 0 && <p className="mt-3 text-[15px] text-sand-800">You have used all {limit} runs this month. The count starts again on the 1st.</p>}
      </div>

      {n > 0 && (
        <div className={cx('border-t border-ember-200', r.dated && 'opacity-80')}><Answers result={r} /></div>
      )}

      {n > 0 && !r.dated && !busy && canRun && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-ember-200 bg-canary-50 px-5 py-5 sm:px-6">
          {isEarly(n) && <button type="button" className={ACTION_QUIET} disabled={off} onClick={() => void ask(MORE)}>Ask {MORE} more times</button>}
          <p className="min-w-0 flex-1 basis-[260px] text-[15px] text-sand-800">{isEarly(n) ? 'One read can be luck. Or change the statement and ask again.' : 'Change the statement and ask again. You will see each answer before and after.'}</p>
        </div>
      )}
      {n > 0 && (
        <details className="border-t border-ember-200 px-5 sm:px-6">
          <summary className="cursor-pointer py-4 text-[16px] font-semibold text-ember-700">How we know</summary>
          <ul className="max-w-[70ch] list-disc space-y-2 pb-6 pl-5 text-[15px] leading-relaxed text-sand-800">
            <li>Each read asks all five buyers once. They only see the statement, not your page.</li>
            <li>Words shown as “the words that did it” were found in the statement by code. Anything the AI made up is left out.</li>
            <li>AI model: {[...new Set(r.reads.map((x) => x.model))].filter(Boolean).join(', ') || 'not recorded'}.</li>
            <li><Link to="/buyers" className={LINK}>See or change your buyers</Link>. They are the same in every page test.</li>
          </ul>
        </details>
      )}
      {left !== null && <p className="border-t border-ember-200 px-5 py-3 text-[14px] text-sand-600 sm:px-6">{used} of {limit} runs used this month.</p>}
    </section>
  );
}
