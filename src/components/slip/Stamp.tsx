import { cx } from '../ui';
import type { Verdict } from '../../data/committee';

const STYLE: Record<Verdict, string> = {
  approved: 'bg-canary-300 text-ember-900',
  blocked: 'bg-red-600 text-white',
  'no-decision': 'bg-ember-800 text-white',
  won: 'bg-canary-300 text-ember-900 ring-2 ring-ember-900',
};
const WORD: Record<Verdict, string> = {
  approved: 'Backs it',
  blocked: 'Blocks',
  'no-decision': 'No vendor chosen',
  won: 'Chosen',
};

/**
 * One buyer's verdict in the result's colour. The red card always sits beside the word. Change `stampKey` to replay the entrance.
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
  const box = size === 'lg' ? 'h-12 px-5 text-[26px]' : size === 'sm' ? 'h-7 px-2.5 text-[15px]' : 'h-8 px-3 text-[17px]';
  return (
    <span
      key={stampKey}
      className={cx('stamp inline-block animate-thump select-none', className)}
      style={{ ['--r' as string]: `${Math.max(-3, Math.min(3, angle / 2))}deg` }}
      role="img"
      aria-label={word}
    >
      <span aria-hidden className={cx('inline-flex items-center gap-2 whitespace-nowrap font-display font-bold leading-none', box, STYLE[verdict])}>
        {verdict === 'blocked' && <span className="h-[0.9em] w-[0.62em] rotate-6 bg-white/90" />}
        {word}
      </span>
    </span>
  );
}
