import type { ReactNode } from 'react';
import { isStanding } from '../../../api/_lib/brief';
import { ROLE } from '../../data/committee';
import { CALL, biggestMove, callIt, isEarly, kOfN, share, type BuyerResult, type Need, type Tally } from '../../logic/pageTest';
import { cx } from '../ui';

/** The one football wink: a red card, always next to the word "Blocks". */
export function RedCard({ className }: { className?: string }) {
  return <span aria-hidden className={cx('inline-block h-[1.05em] w-[0.72em] shrink-0 rotate-6 rounded-[1px] bg-red-500', className)} />;
}

/** One mark per run, so a batch of 20 looks like 20. Red marks are runs where this buyer said no. */
export function RunMarks({ tally, dark }: { tally: Tally; dark?: boolean }) {
  return (
    <span aria-hidden className="flex h-4 w-full max-w-[320px] gap-[3px]">
      {Array.from({ length: Math.min(tally.n, 40) }, (_, i) => (
        <span key={i} className={cx('min-w-0 flex-1', i < Math.round((tally.k * Math.min(tally.n, 40)) / (tally.n || 1)) ? 'bg-red-500' : dark ? 'bg-ember-500' : 'bg-ember-200')} />
      ))}
    </span>
  );
}

/** Final decisions, as a score. */
function Score({ vendors, none, n }: { vendors: { name: string; chosen: number }[]; none: number; n: number }) {
  return (
    <div className="bg-ember-900 px-5 py-5 text-white sm:px-6">
      <p className="text-[14px] text-ember-200">
        Who the buyers chose, out of {n} {n === 1 ? 'run' : 'runs'}
      </p>
      <dl className="mt-3 grid gap-0.5 sm:flex sm:flex-wrap">
        {vendors.map((v, i) => (
          <div key={v.name} className="flex min-w-0 items-center justify-between gap-4 bg-white py-1.5 pl-4 pr-1.5 text-ember-900">
            <dt className="truncate font-display text-[21px] font-bold">
              {v.name}
              {i === 0 && <span className="sr-only"> (your page)</span>}
            </dt>
            <dd className={cx('typed min-w-[2em] px-2 py-0.5 text-center text-[24px] font-extrabold leading-tight', i === 0 ? 'bg-canary-300' : 'bg-ember-100')}>{v.chosen}</dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-4 bg-ember-600 py-1.5 pl-4 pr-1.5">
          <dt className="font-display text-[21px] font-bold">No vendor chosen</dt>
          <dd className="typed min-w-[2em] px-2 py-0.5 text-center text-[24px] font-extrabold leading-tight">{none}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Percentages only help once there are enough runs to divide. */
const often = (t: Tally) => (isEarly(t.n) ? kOfN(t) : `${kOfN(t)} (${share(t)}%)`);

function NeedRow({ need, kind, wasLabel, more }: { need: Need; kind?: 'must_have' | 'deal_breaker'; wasLabel?: string; more?: ReactNode }) {
  const blocks = need.blocked.k > 0;
  return (
    <div>
      <p className="text-[16px] leading-snug text-sand-900">
        <span className="text-sand-600">{isStanding(need.id) ? 'From a lost deal: ' : kind === 'deal_breaker' ? 'Deal-breaker: ' : 'Needs: '}</span>
        <span className="font-semibold">{need.text}</span>
      </p>
      {blocks && need.quote && (
        <figure className="mt-2">
          <blockquote className="text-[16px] leading-relaxed text-sand-900">
            <q className="bg-canary-100 box-decoration-clone px-1 py-0.5">{need.quote.text}</q>
          </blockquote>
          <figcaption className="mt-1.5 [overflow-wrap:anywhere] text-[13.5px] text-sand-600">The sentence behind it{need.quote.url ? `, from ${need.quote.url.replace(/^https?:\/\//, '')}` : ''}</figcaption>
        </figure>
      )}
      {(blocks || need.was) && need.note && <p className="mt-1.5 text-[15px] leading-relaxed text-sand-700">{need.note}</p>}
      {need.was && (
        <p className="mt-1.5 text-[14px] text-sand-600">
          {wasLabel}: blocked in {often(need.was)}. Now {often(need.blocked)}.
        </p>
      )}
      {more && <p className="mt-1.5 text-[14.5px]">{more}</p>}
    </div>
  );
}

/**
 * The page test result: the answer first, then each buyer, the need they own and the
 * sentence behind their call. Used by real tests and by the labelled example.
 */
export function PageResult({
  vendor,
  n,
  vendors,
  none,
  buyers,
  kinds = {},
  versus = 'copy',
  wasLabel = versus === 'buyers' ? 'Before you changed your buyers' : 'On the earlier copy',
  versions = {},
  meta,
  noneWhy,
  early,
  aside,
  evidence,
  how,
  children,
}: {
  vendor: string;
  n: number;
  vendors: { name: string; chosen: number }[];
  none: number;
  buyers: BuyerResult[];
  kinds?: Record<string, 'must_have' | 'deal_breaker'>;
  /** What changed since the earlier answers: the page, or the buyers. */
  versus?: 'copy' | 'buyers';
  wasLabel?: string;
  /** One line under a buyer's name, such as the version that gave these answers. */
  versions?: Record<string, ReactNode>;
  meta?: ReactNode;
  noneWhy?: string;
  /** Too few runs to trust: say so above the answer. */
  early?: boolean;
  /** One line under the answer, such as how an unpublished edit did. */
  aside?: ReactNode;
  /** A link from a need to the answers behind it. */
  evidence?: (buyer: string, need: Need) => ReactNode;
  /** The method, one click away. */
  how?: ReactNode;
  /** The next step. */
  children?: ReactNode;
}) {
  const since = versus === 'buyers' ? 'you changed your buyers' : 'the earlier copy';
  const top = buyers[0];
  const move = biggestMove(buyers);
  const blocking = buyers.filter((b) => b.blocked.k > 0);
  const clear = buyers.filter((b) => b.blocked.k === 0);
  const chosen = vendors.find((v) => v.name === vendor)?.chosen ?? 0;
  return (
    <section aria-labelledby="result-title" className="border border-ember-200 bg-white">
      <div className="px-5 pb-6 pt-6 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="result-title" tabIndex={-1} className="text-[16px] focus-visible:ring-0 focus-visible:ring-offset-0 font-semibold text-sand-700">Who says no, and why</h2>
          {meta && <p className="text-[14px] text-sand-600">{meta}</p>}
        </div>
        {early && <p className="mt-3 inline-block bg-canary-200 px-2 py-1 text-[15px] font-semibold text-ember-900">Early read, not a result. {n} {n === 1 ? 'run' : 'runs'} so far.</p>}
        <p aria-live="polite" className="mt-2 max-w-[24ch] text-balance font-display text-[34px] font-extrabold leading-[1.04] text-ember-900 sm:max-w-none sm:text-[44px]">
          {top && top.blocked.k > 0 ? `${ROLE[top.id] ?? top.id} blocks ${vendor} in ${kOfN(top.blocked)} ${n === 1 ? 'run' : 'runs'}.` : `No buyer blocks ${vendor} in ${n === 1 ? 'this run' : 'these runs'}.`}
        </p>
        {move !== undefined && (
          <p className="mt-3 text-[16px] text-sand-900">
            {move ? (
              <>
                <span className="font-semibold">Biggest change since {since}:</span> {ROLE[move.id] ?? move.id} blocked in {often(move.was!)}, now {often(move.blocked)}. <span className="font-semibold">{CALL[callIt(move.was!, move.blocked)]}.</span>
              </>
            ) : (
              `No buyer changed their answer since ${since}.`
            )}
          </p>
        )}
        {aside && <p className="mt-3 max-w-[75ch] text-[16px] leading-relaxed text-sand-900">{aside}</p>}
      </div>

      <Score vendors={vendors} none={none} n={n} />

      <ul className="divide-y divide-ember-100 px-5 sm:px-6">
        {blocking.map((b) => (
          <li key={b.id} className="grid gap-4 py-6 md:grid-cols-[minmax(0,260px)_1fr] md:gap-8">
            <div>
              <h3 className="text-[18px] font-bold leading-tight text-sand-900">{ROLE[b.id] ?? b.id}</h3>
              {versions[b.id] && <p className="mt-1 text-[14px] text-sand-600">{versions[b.id]}</p>}
              <p className="mt-1.5 flex items-center gap-2 text-[16px] font-semibold text-red-600">
                <RedCard /> Blocks in {kOfN(b.blocked)} {n === 1 ? 'run' : 'runs'}
              </p>
              <div className="mt-3">
                <RunMarks tally={b.blocked} />
              </div>
            </div>
            <div className="max-w-[65ch] space-y-5">
              {b.needs.filter((x) => x.blocked.k > 0 || x.was).map((x) => (
                <NeedRow key={x.id} need={x} kind={kinds[x.id]} wasLabel={wasLabel} more={evidence?.(b.id, x)} />
              ))}
            </div>
          </li>
        ))}
        {clear.map((b) => (
          <li key={b.id} className="grid gap-2 py-5 md:grid-cols-[minmax(0,260px)_1fr] md:gap-8">
            <div>
              <h3 className="text-[18px] font-bold leading-tight text-sand-900">{ROLE[b.id] ?? b.id}</h3>
              {versions[b.id] && <p className="mt-1 text-[14px] text-sand-600">{versions[b.id]}</p>}
              <p className="mt-1 text-[15px] text-sand-700">{b.blocked.n ? 'Does not block' : 'Not tested again'}</p>
            </div>
            <div className="max-w-[65ch] space-y-4">
              {b.needs.map((x) => (
                <NeedRow key={x.id} need={x} kind={kinds[x.id]} wasLabel={wasLabel} more={evidence?.(b.id, x)} />
              ))}
            </div>
          </li>
        ))}
        <li className="grid gap-2 py-5 md:grid-cols-[minmax(0,260px)_1fr] md:gap-8">
          <div>
            <h3 className="text-[18px] font-bold leading-tight text-sand-900">{ROLE.economic_buyer}</h3>
            {versions.economic_buyer && <p className="mt-1 text-[14px] text-sand-600">{versions.economic_buyer}</p>}
            <p className="mt-1 text-[15px] text-sand-700">Can veto the final decision</p>
          </div>
          <p className="max-w-[65ch] text-[16px] leading-relaxed text-sand-900">
            {vendor} was chosen in {chosen} of {n} {n === 1 ? 'run' : 'runs'}.{none > 0 ? ` No vendor was chosen in ${none}${noneWhy ? `, most often because ${noneWhy}` : ''}.` : ''}
          </p>
        </li>
      </ul>

      {children && <div className="border-t border-ember-200 bg-canary-50 px-5 py-6 sm:px-6">{children}</div>}
      {how && (
        <details className="group border-t border-ember-200 px-5 sm:px-6">
          <summary className="cursor-pointer py-4 text-[16px] font-semibold text-ember-700">How we know</summary>
          <div className="max-w-[70ch] pb-6 text-[15px] leading-relaxed text-sand-800">{how}</div>
        </details>
      )}
    </section>
  );
}
