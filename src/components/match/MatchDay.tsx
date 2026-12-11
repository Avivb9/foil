import { AB, BASELINE, DESKS, VENDORS, fmtP } from '../../data/committee';
import { cx } from '../ui';

/**
 * The Berlin sample deal told as a match. First half: the live pages. Second
 * half: the same committee after one edit to the tested vendor's pricing page.
 * Every number is read from lab.json through data/committee; nothing is typed in.
 */
export type Half = 'first' | 'second';

const row = (label: string) => AB.rows.find((r) => r.label.startsWith(label))!;
const winRow = row(`${AB.vendor} wins`);
const techRow = row('Technical evaluator');
const procRow = row('Procurement');

export const MATCH = {
  vendor: AB.vendor,
  rivals: VENDORS.filter((v) => v !== AB.vendor),
  first: {
    n: BASELINE.noDecision.n,
    wins: { [AB.vendor]: winRow.before.k } as Record<string, number>,
    noDecision: BASELINE.noDecision.k,
  },
  second: {
    n: winRow.after.n,
    wins: { [AB.vendor]: winRow.after.k } as Record<string, number>,
    noDecision: winRow.after.n - winRow.after.k,
  },
};

/** Share of meetings in which each desk backed the tested vendor (did not block it). */
export function players(half: Half) {
  return DESKS.map((d) => {
    if (d.id === 'economic_buyer') {
      const n = half === 'first' ? MATCH.first.n : MATCH.second.n;
      const k = half === 'first' ? MATCH.first.wins[AB.vendor] : MATCH.second.wins[AB.vendor];
      return { id: d.id, role: d.role, owns: 'Signs or walks', backed: k, n, measured: true, verb: 'signed' };
    }
    const s = half === 'first' ? d.before : d.after;
    if (!s) return { id: d.id, role: d.role, owns: d.owns, backed: d.before.n - d.before.k, n: d.before.n, measured: false, verb: 'backed' };
    return { id: d.id, role: d.role, owns: d.owns, backed: s.n - s.k, n: s.n, measured: true, verb: 'backed' };
  });
}

export function commentary(half: Half) {
  const v = AB.vendor;
  if (half === 'first') {
    return [
      { tag: 'KO', text: `${MATCH.first.n} committees read the live pages of ${VENDORS.join(', ')}.` },
      { tag: 'TE', text: `Technical evaluator blocks ${v} in ${techRow.before.k} of ${techRow.before.n}: no proof it works with the Snowflake warehouse.` },
      { tag: 'PR', text: `Procurement blocks ${v} in ${procRow.before.k} of ${procRow.before.n}: the pricing does not read as predictable.` },
      { tag: 'FT', text: `Full time. All ${BASELINE.noDecision.k} committees walk away from every vendor. Nobody scores.` },
    ];
  }
  return [
    { tag: 'ED', text: `Two paragraphs added to ${v}’s pricing page, one for each desk that blocked. Every other page is byte-identical.` },
    { tag: 'TE', text: `The warehouse paragraph lands. Technical evaluator blocks ${techRow.after.k} of ${techRow.after.n} (${fmtP(techRow.p)}).` },
    { tag: 'RED', text: `Procurement digs in: blocks ${procRow.after.k} of ${procRow.after.n} after the spending-cap copy (${fmtP(procRow.p)}). The edit backfired.` },
    { tag: 'FT', text: `${v} wins ${winRow.after.k} of ${winRow.after.n}. ${MATCH.rivals.join(' and ')}, not edited, stay blocked in every meeting.` },
  ];
}

export function HalfToggle({ half, onChange }: { half: Half; onChange: (h: Half) => void }) {
  return (
    <div role="radiogroup" aria-label="Which half of the sample match" className="inline-flex border-2 border-ember-600 bg-ember-800 p-1">
      {(
        [
          ['first', '1st half · live pages'],
          ['second', '2nd half · after one edit'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          role="radio"
          aria-checked={half === id}
          onClick={() => onChange(id)}
          className={cx(
            'press h-9 whitespace-nowrap px-3 font-display text-[16px] font-bold uppercase tracking-[0.02em] sm:px-4',
            half === id ? 'bg-canary-300 text-ember-900' : 'text-ember-200 hover:text-white',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** The broadcast score bug. */
export function Scoreboard({ half }: { half: Half }) {
  const m = half === 'first' ? MATCH.first : MATCH.second;
  return (
    <div className="flex flex-wrap items-stretch font-display uppercase" aria-live="polite">
      <span className="flex items-center bg-red-500 px-3.5 py-2 text-[18px] font-extrabold italic text-white">{half === 'first' ? 'HT' : 'FT'}</span>
      {VENDORS.map((v, i) => {
        const wins = m.wins[v] ?? 0;
        const tested = v === AB.vendor;
        return (
          <span key={v} className={cx('flex items-center gap-2 bg-white px-3.5 py-2 text-[20px] font-extrabold text-ember-900 sm:text-[22px]', i > 0 && 'border-l-2 border-ember-900')}>
            {v}
            <span className={cx('min-w-[1.6em] px-1.5 text-center tabular-nums transition-colors duration-300', tested && wins > 0 ? 'bg-canary-300' : 'bg-ember-100')}>{wins}</span>
          </span>
        );
      })}
      <span className="flex items-center gap-2 bg-ember-700 px-3.5 py-2 text-[18px] font-bold text-white">
        No decision <span className="tabular-nums text-canary-300">{m.noDecision}</span>
      </span>
      <span className="flex items-center bg-ember-800 px-3.5 py-2 text-[16px] font-semibold normal-case text-ember-200">{m.n} meetings played</span>
    </div>
  );
}

/** Match report: who each player backed, the commentary and the coach's play. */
export function MatchReport({ half, className }: { half: Half; className?: string }) {
  const ps = players(half);
  const notes = commentary(half);
  const m = half === 'first' ? MATCH.first : MATCH.second;
  return (
    <div className={cx('border-t-[6px] border-canary-300 bg-ember-800 text-white', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ember-600 px-5 py-4 sm:px-6">
        <p className="font-display text-[24px] font-extrabold uppercase leading-none sm:text-[26px]">
          Match report · {MATCH.vendor} vs {MATCH.rivals.join(' & ')}
        </p>
        <p className="text-[14px] text-ember-300">Sample deal · Berlin Series B · {m.n} meetings</p>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="border-b border-ember-600 px-5 py-5 sm:px-6 lg:border-b-0 lg:border-r">
          <p className="font-display text-[18px] font-extrabold uppercase text-ember-300">How often each player backed {MATCH.vendor}</p>
          <ul className="mt-4 space-y-4">
            {ps.map((p) => {
              const share = p.backed / p.n;
              return (
                <li key={p.id}>
                  <div className="flex items-baseline justify-between gap-3 text-[15px] font-bold">
                    <span>
                      {p.role} <span className="font-medium text-ember-300">· {p.owns}</span>
                    </span>
                    <span className="typed shrink-0 text-[17px]">
                      {p.measured ? `${p.verb} ${p.backed} of ${p.n}` : 'Not re-scored'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-3 bg-ember-100" aria-hidden>
                    <div
                      className={cx('h-full transition-[width] duration-500 ease-out', p.measured ? 'bg-canary-300' : 'bg-ember-400')}
                      style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-[13px] leading-snug text-ember-300">
            Yellow is the share of meetings where that desk did not block {MATCH.vendor}. Security and the champion were satisfied by the live page and their pages were not edited.
          </p>
        </div>
        <div className="flex flex-col gap-3.5 px-5 py-5 sm:px-6">
          <p className="font-display text-[18px] font-extrabold uppercase text-ember-300">Commentary</p>
          <ol className="space-y-3">
            {notes.map((c) => (
              <li key={c.text} className="flex gap-3">
                {c.tag === 'RED' ? (
                  <span className="mx-2.5 mt-0.5 h-[22px] w-4 shrink-0 -rotate-6 bg-red-500" role="img" aria-label="Red card" />
                ) : (
                  <span className="w-9 shrink-0 font-display text-[19px] font-extrabold text-canary-300">{c.tag}</span>
                )}
                <p className="text-[15px] leading-snug">{c.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-auto bg-canary-300 px-4 py-3.5 text-ember-900">
            <p className="font-display text-[16px] font-extrabold uppercase">Coach’s play</p>
            <p className="mt-1 text-[15px] font-medium leading-snug">
              {half === 'first'
                ? 'Two desks are blocking on two missing proofs. Add one paragraph for each, then replay the same committee.'
                : 'Keep the warehouse paragraph. Rewrite the pricing block so procurement sees a cost it can predict, then replay.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

