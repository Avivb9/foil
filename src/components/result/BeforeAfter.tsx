import { Check, Copy } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ROLE, theBuyer } from '../../data/committee';
import { CALL, kOfN, runsToCall, type Call, type EditTest, type Tally } from '../../logic/pageTest';
import { cx } from '../ui';
import { ACTION, ACTION_QUIET, LINK } from './actions';
import { RunMarks } from './PageResult';

const TONE: Record<Call, string> = {
  early: 'bg-canary-200 text-ember-900',
  close: 'bg-canary-200 text-ember-900',
  better: 'bg-ember-900 text-white',
  worse: 'bg-red-600 text-white',
};

/** One of the three answers a comparison can give, always in words. */
export function CallTag({ call, className }: { call: Call; className?: string }) {
  return <span className={cx('inline-block px-2 py-0.5 font-semibold', TONE[call], className)}>{CALL[call]}</span>;
}

function Side({ title, tally }: { title: string; tally: Tally }) {
  return (
    <div className="bg-white p-4 sm:p-5">
      <p className="text-[15px] font-semibold text-sand-700">{title}</p>
      <p className="mt-1 font-display text-[34px] font-extrabold leading-none text-ember-900">{tally.n ? kOfN(tally) : 'No runs yet'}</p>
      <div className="mt-3"><RunMarks tally={tally} /></div>
    </div>
  );
}

const minutes = (runs: number) => `about ${Math.max(1, Math.round((runs * 20) / 60))} minutes`;

/** What one unpublished paragraph did: two numbers, one plain answer, one next step. */
export function BeforeAfter({
  tests,
  shown,
  onShow,
  disabled,
  progress,
  onMore,
  onPublished,
  how,
}: {
  tests: EditTest[];
  shown: EditTest;
  onShow: (id: string) => void;
  disabled: boolean;
  /** Runs are being added right now. */
  progress: boolean;
  onMore: (t: EditTest, need: { before: number; after: number }) => void;
  onPublished: () => void;
  how?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const t = shown;
  const who = theBuyer(t.edit.owner);
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  const more = t.call === 'better' || t.call === 'worse' ? null : runsToCall(t.before, t.after);
  const adds = more ? more.before + more.after : 0;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(t.edit.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  const answer: Record<Call, string> = {
    early: t.after.n ? `So few runs can swing either way by luck. After ${adds} more, Foil can tell a clear change from luck.` : 'The buyers have not read this edit yet.',
    close: more ? 'The difference could still be luck. A full test settles it.' : 'After a full test, the difference could still be luck. Try a bigger change, or answer another need.',
    better: `${Who} blocks your page less often with the new paragraph. Luck alone would rarely do this.`,
    worse: `${Who} blocks your page more often with the new paragraph. Keep the words you have.`,
  };
  return (
    <section aria-labelledby="edit-title" className="mt-8 border-t border-ember-200 pt-6">
      <h3 id="edit-title" tabIndex={-1} className="text-[18px] font-bold text-sand-900 focus-visible:ring-0 focus-visible:ring-offset-0">Before and after</h3>
      <p className="mt-1 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
        How often {who} blocks your page on “{t.need}”.
      </p>
      <div className="mt-4 grid gap-0.5 bg-ember-200 p-0.5 sm:grid-cols-2">
        <Side title="Published page" tally={t.before} />
        <Side title="With your edit (not published)" tally={t.after} />
      </div>
      <p aria-live="polite" className="mt-4 text-[17px]"><CallTag call={t.call} /></p>
      <p className="mt-2 max-w-[65ch] text-[16px] leading-relaxed text-sand-900">{answer[t.call]}</p>
      {t.after.n > 0 && (
        <ul className="mt-2 max-w-[65ch] list-disc space-y-1 pl-5 text-[15.5px] leading-relaxed text-sand-800">
          {t.still && <li>{t.still.quote ? <>When they still say no, they point to <q>{t.still.quote.text}</q></> : 'When they still say no, they find no sentence that answers this need.'}</li>}
          {t.also && <li>They also block on “{t.also.text}” in {kOfN(t.also.blocked)} runs. That needs its own edit.</li>}
          {t.harmed.map((b) => (
            <li key={b.id}><b className="font-semibold">Watch out:</b> {theBuyer(b.id)} now blocks in {kOfN(b.blocked)}, up from {kOfN(b.was!)}.</li>
          ))}
        </ul>
      )}

      {!progress && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {more && (
            <button type="button" className={ACTION} disabled={disabled} onClick={() => onMore(t, more)}>
              {t.after.n ? (more.goal === 10 ? `Get an answer: ${adds} more runs` : `Run the full comparison: ${adds} more runs`) : `Ask the buyers: ${adds} runs`}
            </button>
          )}
          {t.call === 'better' && (
            <>
              <button type="button" className={ACTION} onClick={() => void copy()}>{copied ? <Check className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />} {copied ? 'Copied' : 'Copy the new paragraph'}</button>
              <button type="button" className={ACTION_QUIET} disabled={disabled} onClick={onPublished}>I published it. Read my page again</button>
            </>
          )}
        </div>
      )}
      {more && !progress && (
        <p className="mt-2 max-w-[65ch] text-[14.5px] text-sand-700">
          {minutes(adds).replace(/^a/, 'A')}. {more.before > 0 && more.after > 0 ? `${more.before} on your published page and ${more.after} on your edit, so both sides reach ${more.goal}.` : `That brings both sides to ${more.goal}.`} Uses {adds} of your monthly runs.
        </p>
      )}

      <details className="mt-4 max-w-[70ch]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">What was tested, and every buyer’s answer</summary>
        <div className="space-y-4 pb-2 pt-2 text-[15px] leading-relaxed text-sand-800">
          <div>
            <p className="font-semibold text-sand-900">{t.edit.how === 'replace' ? 'This paragraph' : 'Under this paragraph'}</p>
            <p className="[overflow-wrap:anywhere]">{t.edit.at}</p>
            <p className="mt-2 font-semibold text-sand-900">{t.edit.how === 'replace' ? 'became' : 'Foil added'}</p>
            <p className="[overflow-wrap:anywhere]">{t.edit.text}</p>
          </div>
          {t.after.n > 0 && (
            <table className="w-full text-left">
              <thead className="text-sand-600">
                <tr><th scope="col" className="py-1 pr-3 font-semibold">Buyer blocks in</th><th scope="col" className="py-1 pr-3 font-semibold">Published</th><th scope="col" className="py-1 font-semibold">With your edit</th></tr>
              </thead>
              <tbody>
                {t.buyers.map((b) => (
                  <tr key={b.id} className="border-t border-ember-100"><th scope="row" className="py-1.5 pr-3 font-normal text-sand-900">{ROLE[b.id] ?? b.id}</th><td className="py-1.5 pr-3">{b.was ? kOfN(b.was) : '–'}</td><td className="py-1.5">{kOfN(b.blocked)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {how}
        </div>
      </details>

      {tests.length > 1 && (
        <div className="mt-4">
          <h4 className="text-[16px] font-bold text-sand-900">Edits you tested on this copy</h4>
          <ul className="mt-2 divide-y divide-ember-100 border border-ember-200 bg-white">
            {tests.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-4 py-3">
                <p className="min-w-0 flex-1 basis-[260px] text-[15px] text-sand-900">
                  <span className="line-clamp-2">{x.edit.text}</span>
                  <span className="mt-0.5 block text-[14px] text-sand-600">Blocked in {kOfN(x.before)}, then {x.after.n ? kOfN(x.after) : 'no runs yet'}. {CALL[x.call]}</span>
                </p>
                {x.id === t.id ? <span className="text-[14.5px] font-semibold text-sand-600">Shown above</span> : <button type="button" className={cx(LINK, 'min-h-11 text-[15px]')} onClick={() => onShow(x.id)}>Show<span className="sr-only"> this edit: {x.edit.text.slice(0, 60)}</span></button>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
