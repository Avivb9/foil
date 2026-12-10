import { useState } from 'react';
import { DESKS, SUPPORT, VENDOR_NAME, fmtP, ofN, pct, type Desk } from '../../data/committee';
import { cx } from '../ui';
import { Stamp } from './Stamp';

export type SlipState = 'before' | 'after';

const ANGLES = [-7, 4, -3, 6, -5];

function measured(d: Desk, state: SlipState) {
  const what = d.id === 'economic_buyer' ? 'walked away' : 'blocked';
  if (state === 'after' && d.after) {
    const extra = d.id === 'economic_buyer' ? `${VENDOR_NAME} won ${d.after.n - d.after.k}` : fmtP(d.after.p);
    return { verdict: d.after.verdict, line: `${what} ${ofN(d.after.k, d.after.n)} · ${pct(d.after.k / d.after.n)}`, extra };
  }
  return {
    verdict: d.before.verdict,
    line: `${what} ${ofN(d.before.k, d.before.n)} · ${pct(d.before.k / d.before.n)}`,
    extra: state === 'after' ? 'not re-measured' : null,
  };
}

/**
 * The interoffice routing slip for the Berlin sample deal. Each desk stamps the
 * vendor's page; toggling the edit re-stamps the desks that moved.
 */
export function RoutingSlip({
  state: controlled,
  onStateChange,
  compact,
  className,
}: {
  state?: SlipState;
  onStateChange?: (s: SlipState) => void;
  compact?: boolean;
  className?: string;
}) {
  const [own, setOwn] = useState<SlipState>('before');
  const state = controlled ?? own;
  const set = (s: SlipState) => (onStateChange ? onStateChange(s) : setOwn(s));
  const support = state === 'after' ? SUPPORT.after : SUPPORT.before;

  return (
    <div className={cx('relative text-ember-800', className)}>
      {/* the carbon sheet beneath */}
      <div aria-hidden className="absolute inset-0 translate-x-2 translate-y-2 rotate-[0.8deg] rounded-[2px] bg-white shadow-sheet" />
      <div className="relative rounded-[2px] bg-canary-50 shadow-sheet">
        <div aria-hidden className="perf-top h-[6px] text-canary-50" style={{ marginTop: -6 }} />
        <div className="border-b-2 border-ember-700 px-5 pb-3 pt-4 sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="form-title text-[15px] text-ember-800 sm:text-base">Interoffice routing slip</p>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ember-700">Form FL-5 · Committee review</p>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[11px] uppercase tracking-[0.06em] text-ember-700">
            <div>
              <dt className="font-semibold">Deal</dt>
              <dd className="typed mt-0.5 text-[13px] normal-case tracking-normal text-sand-900">Berlin analytics, Series B</dd>
            </div>
            <div>
              <dt className="font-semibold">Page under review</dt>
              <dd className="typed mt-0.5 text-[13px] normal-case tracking-normal text-sand-900">{VENDOR_NAME} pricing</dd>
            </div>
            <div className="col-span-2">
              <dt className="font-semibold">Copy</dt>
              <dd className="mt-1">
                <div role="radiogroup" aria-label="Which version of the page" className="inline-flex rounded-[2px] border border-ember-700 bg-white p-0.5 normal-case tracking-normal">
                  {(['before', 'after'] as const).map((s) => (
                    <button
                      key={s}
                      role="radio"
                      aria-checked={state === s}
                      onClick={() => set(s)}
                      className={cx(
                        'press h-7 whitespace-nowrap rounded-[1px] px-3 text-[12px] font-semibold',
                        state === s ? 'bg-ember-700 text-white' : 'text-ember-700 hover:bg-ember-50',
                      )}
                    >
                      {s === 'before' ? 'As published' : 'With 2 paragraphs added'}
                    </button>
                  ))}
                </div>
              </dd>
            </div>
          </dl>
        </div>

        <ol className="divide-y divide-ember-200">
          {DESKS.map((d, i) => {
            const m = measured(d, state);
            const moved = state === 'after' && d.after && d.after.verdict !== d.before.verdict;
            const backfired = state === 'after' && d.after && d.after.verdict === d.before.verdict && d.after.k / d.after.n > d.before.k / d.before.n + 0.1;
            return (
              <li key={d.id} className={cx('grid items-center gap-x-3 px-5 sm:px-6', compact ? 'grid-cols-[1.25rem_1fr_auto] py-2.5' : 'grid-cols-[1.5rem_1fr_auto] py-3.5')}>
                <span className="typed text-[13px] text-ember-600">{i + 1}.</span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold leading-tight text-sand-900">{d.role}</p>
                  <p className="mt-0.5 truncate text-[12px] text-ember-700">{d.owns}</p>
                  {!compact && (
                    <p className="typed mt-1 text-[12px] text-sand-700">
                      {m.line}
                      {m.extra && <span className={cx('block', moved ? 'font-bold text-stamp-green' : backfired ? 'font-bold text-stamp-red' : 'text-sand-600')}>{m.extra}</span>}
                    </p>
                  )}
                </div>
                <div className="flex w-[104px] justify-end sm:w-[160px] [&_svg]:h-auto [&_svg]:w-full sm:[&_svg]:w-auto">
                  <Stamp verdict={m.verdict} stampKey={`${d.id}-${state}-${m.verdict}`} angle={ANGLES[i]} size={compact ? 'sm' : 'md'} />
                </div>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-end justify-between gap-3 border-t-2 border-ember-700 px-5 py-3.5 sm:px-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ember-700">Committee support for {VENDOR_NAME}</p>
            <p className="typed mt-0.5 text-[22px] font-bold leading-none text-sand-900">
              {support.toFixed(1)} <span className="text-[13px] font-normal text-sand-700">of 5</span>
            </p>
          </div>
          <p className="max-w-[16rem] text-right text-[11.5px] leading-snug text-sand-700">
            {state === 'before' ? '20 simulated committees read the live page.' : '18 committees re-read the page with two paragraphs added. Nothing else changed.'}
          </p>
        </div>
      </div>
    </div>
  );
}
