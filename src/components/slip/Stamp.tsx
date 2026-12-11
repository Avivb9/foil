import { cx } from '../ui';
import type { Verdict } from '../../data/committee';

const STYLE: Record<Verdict, string> = {
  approved: 'bg-canary-300 text-ember-900',
  blocked: 'bg-red-500 text-white',
  'no-decision': 'bg-ember-800 text-white',
  won: 'bg-canary-300 text-ember-900 ring-2 ring-ember-900',
};
const WORD: Record<Verdict, string> = {
  approved: 'Backed',
  blocked: 'Blocked',
  'no-decision': 'No decision',
  won: 'Signed',
};

/**
 * A broadcast verdict chip: a skewed score tab in the result's colour. Blocked
 * reads as a red card. Change `stampKey` to replay the entrance.
 */
export function Stamp({
  verdict,
  stampKey,
  angle = 0,
  size = 'md',
  className,
  label,
}: {
  verdict: Verdict;
  stampKey?: string | number;
  angle?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}) {
  const word = label ?? WORD[verdict];
  const box = size === 'lg' ? 'h-12 px-5 text-[26px]' : size === 'sm' ? 'h-7 px-2.5 text-[15px]' : 'h-9 px-3.5 text-[20px]';
  return (
    <span
      key={stampKey}
      className={cx('stamp inline-block animate-thump select-none', className)}
      style={{ ['--r' as string]: `${Math.max(-3, Math.min(3, angle / 2))}deg` }}
      role="img"
      aria-label={word}
    >
      <span aria-hidden className={cx('inline-flex -skew-x-[8deg] items-center gap-2 font-display font-extrabold uppercase italic leading-none', box, STYLE[verdict])}>
        {verdict === 'blocked' && <span className="h-[0.9em] w-[0.62em] rotate-6 bg-white/90" />}
        {word}
      </span>
    </span>
  );
}
