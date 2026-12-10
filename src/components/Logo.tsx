import { cx } from './ui';

/** Foil mark: a rubber-stamp impression, a ruled box with the F set inside, set at an angle. */
export function LogoMark({ className, size = 28, inverse }: { className?: string; size?: number; inverse?: boolean }) {
  const ink = inverse ? '#ffffff' : '#213588';
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={className} aria-hidden>
      <g transform="rotate(-8 16 16)">
        <rect x="4" y="4" width="24" height="24" rx="3" fill="none" stroke={ink} strokeWidth="2.4" />
        <rect x="7.2" y="7.2" width="17.6" height="17.6" rx="1.5" fill="none" stroke={ink} strokeWidth="0.9" />
        <path d="M12.5 22.5V10h8M12.5 16h6" stroke="#c4281c" strokeWidth="3" strokeLinecap="square" fill="none" />
      </g>
    </svg>
  );
}

export function Logo({ className, dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-2', className)}>
      <LogoMark inverse={dark} />
      <span className={cx('form-title text-[19px] leading-none', dark ? 'text-white' : 'text-ember-800')}>Foil</span>
    </span>
  );
}
