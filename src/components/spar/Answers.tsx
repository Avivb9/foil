import { ROLE } from '../../data/committee';
import { CALL, callIt, kOfN } from '../../logic/pageTest';
import type { StatementResult } from '../../logic/statement';
import { RedCard, RunMarks } from '../result/PageResult';

/** What each AI buyer said about a statement: how often they stop, the words that did it, and what would help. */
export function Answers({ result: r }: { result: StatementResult }) {
  return (
    <ul className="divide-y divide-ember-100 px-5 sm:px-6">
      {r.buyers.map((b) => (
        <li key={b.id} className="grid gap-3 py-5 xl:grid-cols-[minmax(0,220px)_1fr] xl:gap-8">
          <div>
            <h3 className="text-[18px] font-bold leading-tight text-sand-900">{ROLE[b.id] ?? b.id}</h3>
            {b.versions.some((v) => v > 1) && <p className="mt-1 text-[14px] text-sand-600">Your version {b.versions.join(' and ')} of this buyer</p>}
            {b.stops.k ? (
              <>
                <p className="mt-1.5 flex items-center gap-2 text-[16px] font-semibold text-red-600"><RedCard /> Stops in {kOfN(b.stops)}</p>
                <div className="mt-2.5"><RunMarks tally={b.stops} /></div>
              </>
            ) : (
              <p className="mt-1 text-[15px] text-sand-700">Reads on</p>
            )}
          </div>
          <div className="max-w-[62ch] text-[16px] leading-relaxed text-sand-900">
            <p>“{b.answer.says}”</p>
            {b.stops.k > 0 && (b.answer.quote ? (
              <p className="mt-2 text-[15px] text-sand-700">The words that did it: <q className="bg-canary-100 box-decoration-clone px-1 py-0.5 text-sand-900">{b.answer.quote}</q></p>
            ) : (
              <p className="mt-2 text-[15px] text-sand-700">It is about something the statement does not say.</p>
            ))}
            {b.answer.fix && <p className="mt-2 text-[15px]"><span className="font-semibold">What would help:</span> {b.answer.fix}</p>}
            {b.was && b.was.n > 0 && (
              <p className="mt-2 text-[14px] text-sand-600">
                {r.versus === 'buyers' ? 'Before you changed your buyers' : 'On the earlier wording'}: stopped in {kOfN(b.was)}. Now {kOfN(b.stops)}. {CALL[callIt(b.was, b.stops)]}.
              </p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
