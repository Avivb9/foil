import { cx } from './ui';

/** Foil mark: a broadcast score tab, skewed like a scoreboard bug, with the F cut into it. */
export function LogoMark({ className, size = 28, inverse: _inverse }: { className?: string; size?: number; inverse?: boolean }) {
  const ink = '#0a1330';
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden>
      <path d="M8 4h22l-6 24H2z" fill="#ffe14d" />
      <path d="M11.6 23.5 15.4 8.5h9.2M13.4 16.4h6.8" stroke={ink} strokeWidth="3.4" strokeLinecap="square" fill="none" />
      <path d="M26.5 28h4.3l1.2-4.6h-4.3z" fill="#ff2e5b" />
    </svg>
  );
}

export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className={cx('broadcast text-[27px] leading-none', dark ? 'text-white' : 'text-ember-900')}>
        Foil<span className={dark ? 'text-canary-300' : 'text-red-500'}>.</span>
      </span>
    </span>
  );
}
