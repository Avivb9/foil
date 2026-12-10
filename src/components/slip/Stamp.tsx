import { useId } from 'react';
import { cx } from '../ui';
import type { Verdict } from '../../data/committee';

const INK: Record<Verdict, string> = {
  approved: '#1b7a3d',
  blocked: '#c4281c',
  'no-decision': '#5a3a9c',
  won: '#1b7a3d',
};
const WORD: Record<Verdict, string> = {
  approved: 'Approved',
  blocked: 'Blocked',
  'no-decision': 'No decision',
  won: 'Signed',
};

/**
 * A rubber-stamp impression. Ink is broken up with a turbulence mask so it reads
 * as pressed, not printed. Change `stampKey` to replay the thump.
 */
export function Stamp({
  verdict,
  stampKey,
  angle = -6,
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
  const id = useId().replace(/:/g, '');
  const word = label ?? WORD[verdict];
  const ink = INK[verdict];
  const w = size === 'lg' ? 200 : size === 'sm' ? 104 : 148;
  const h = size === 'lg' ? 62 : size === 'sm' ? 34 : 46;
  const fs = size === 'lg' ? 25 : size === 'sm' ? 13 : 18;
  const textLen = Math.min(w - (size === 'sm' ? 18 : 26), word.length * fs * 0.78);
  return (
    <span
      key={stampKey}
      className={cx('stamp inline-block animate-thump select-none', className)}
      style={{ ['--r' as string]: `${angle}deg` }}
      role="img"
      aria-label={word}
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
        <defs>
          <filter id={`rough-${id}`} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={word.length * 7} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" />
          </filter>
          <filter id={`wear-${id}`}>
            <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed={word.length * 3 + 1} />
            <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.4 1.75" />
          </filter>
          <mask id={`m-${id}`}>
            <rect width={w} height={h} fill="white" filter={`url(#wear-${id})`} />
          </mask>
        </defs>
        <g mask={`url(#m-${id})`} filter={`url(#rough-${id})`} fill="none" stroke={ink}>
          <rect x="2" y="2" width={w - 4} height={h - 4} rx="4" strokeWidth={size === 'sm' ? 2 : 3} />
          <rect x={size === 'sm' ? 5 : 7} y={size === 'sm' ? 5 : 7} width={w - (size === 'sm' ? 10 : 14)} height={h - (size === 'sm' ? 10 : 14)} rx="2" strokeWidth="1" />
          <text
            x={w / 2}
            y={h / 2 + fs * 0.36}
            textAnchor="middle"
            fill={ink}
            stroke="none"
            fontSize={fs}
            textLength={textLen}
            lengthAdjust="spacingAndGlyphs"
            style={{ fontFamily: '"Archivo Variable", Archivo, sans-serif', fontWeight: 800, fontVariationSettings: '"wdth" 125', letterSpacing: '0.04em', textTransform: 'uppercase' }}
          >
            {word}
          </text>
        </g>
      </svg>
    </span>
  );
}
