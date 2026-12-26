import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { initials } from '../data/personas';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

// ─── Button ────────────────────────────────────────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dark';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-ember-900 text-white shadow-[inset_0_-3px_0_#ffe14d] hover:bg-ember-700 disabled:bg-ember-300 disabled:shadow-none',
  secondary: 'bg-white text-ember-900 border border-ember-200 hover:bg-ember-50 hover:border-ember-300 disabled:text-sand-400',
  ghost: 'text-sand-700 hover:bg-sand-200/60 hover:text-sand-900 disabled:text-sand-400',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-red-300',
  dark: 'bg-sand-900 text-sand-50 hover:bg-sand-800 disabled:bg-sand-500',
};
const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-5 text-[15px] gap-2',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      // Inside a form a button sends it unless it says otherwise, so the ones that send say type="submit".
      type="button"
      disabled={disabled || loading}
      className={cx(
        'press inline-flex select-none items-center justify-center whitespace-nowrap rounded-[2px] font-semibold disabled:cursor-not-allowed',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('press inline-flex h-9 w-9 items-center justify-center rounded-[3px] text-ember-700 hover:bg-ember-50 hover:text-ember-900', className)}
      {...rest}
    >
      {children}
    </button>
  );
}

// ─── Badge ─────────────────────────────────────────────────────────────────

const BADGE_TONES = {
  neutral: 'bg-sand-100 text-sand-700 ring-sand-200',
  ember: 'bg-ember-50 text-ember-700 ring-ember-200',
  green: 'bg-[#eaf5ee] text-stamp-green ring-[#bfe0ca]',
  amber: 'bg-canary-100 text-[#6b5300] ring-canary-300',
  red: 'bg-[#fbecea] text-red-700 ring-[#f1c4bf]',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  violet: 'bg-[#f1ecf9] text-stamp-violet ring-[#d6c9ef]',
};
export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = 'neutral', children, className, dot }: { tone?: BadgeTone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 py-0.5 text-[12px] font-semibold ring-1 ring-inset', BADGE_TONES[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

// ─── Avatar ────────────────────────────────────────────────────────────────

const AVATAR_COLORS = ['#213588', '#1b7a3d', '#5a3a9c', '#c4281c', '#2a42a0', '#6b5300', '#2b2f3a'];
export function colorFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({ name, color, size = 32, className, ring }: { name: string; color?: string; size?: number; className?: string; ring?: boolean }) {
  const bg = color ?? colorFor(name);
  return (
    <span
      className={cx('inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white', ring && 'ring-2 ring-[#ffffff]', className)}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36), background: `linear-gradient(145deg, ${bg}, ${shade(bg)})` }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

function shade(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) - 40);
  const g = Math.max(0, ((n >> 8) & 255) - 40);
  const b = Math.max(0, (n & 255) - 40);
  return `rgb(${r},${g},${b})`;
}

// ─── Dialog focus ──────────────────────────────────────────────────────────

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keeps the keyboard inside an open dialog, closes it on Escape, and gives focus back afterwards. */
export function useDialogFocus(ref: RefObject<HTMLElement>, open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    // Move focus at once, so the first key typed lands in the dialog. Try again if it was not drawn yet.
    const enter = () => {
      const el = ref.current;
      if (!el || el.contains(document.activeElement)) return;
      const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('input, textarea, select') ?? el.querySelector<HTMLElement>(FOCUSABLE);
      first?.focus();
    };
    enter();
    const t = window.setTimeout(enter, 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !ref.current) return;
      const all = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!all.length) return;
      const now = document.activeElement as HTMLElement;
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (now === edge || !ref.current.contains(now)) {
        e.preventDefault();
        (e.shiftKey ? all[all.length - 1] : all[0]).focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.clearTimeout(t);
      // The button that opened it can be gone, for example after a delete. The page takes the focus then.
      (back?.isConnected ? back : document.getElementById('main'))?.focus({ preventScroll: true });
    };
  }, [open, ref]);
}

// ─── Modal ─────────────────────────────────────────────────────────────────

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useDialogFocus(ref, open, onClose);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto p-4 pt-[10vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="fixed inset-0 bg-sand-950/40 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={cx('relative w-full rounded-[5px] border border-sand-200 bg-[#ffffff] shadow-lift', width)}
          >
            <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
              <div>
                <h2 id={titleId} className="font-display text-[23px] font-bold leading-tight text-ember-900">
                  {title}
                </h2>
                {description && <p className="mt-1 text-sm text-sand-600">{description}</p>}
              </div>
              <IconButton label="Close" onClick={onClose} className="-mr-2 -mt-1 h-8 w-8">
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            {children && <div className="px-6 py-3">{children}</div>}
            {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sand-200/80 bg-sand-50/60 px-6 py-3.5">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

// ─── Dropdown menu ─────────────────────────────────────────────────────────

export interface MenuItem {
  label: ReactNode;
  icon?: ReactNode;
  hint?: ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  divider?: boolean;
  heading?: boolean;
  checked?: boolean;
}

export function Menu({
  trigger,
  items,
  align = 'left',
  width = 'w-60',
  header,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  items: MenuItem[];
  align?: 'left' | 'right';
  width?: string;
  header?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const items = () => [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const t = window.setTimeout(() => items()[0]?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        ref.current?.querySelector<HTMLElement>('button')?.focus();
      } else if (e.key === 'Tab') setOpen(false);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = items();
        const at = all.indexOf(document.activeElement as HTMLElement);
        all[(at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.12 }}
            className={cx(
              'absolute z-50 mt-1.5 overflow-hidden rounded-[3px] border border-sand-200 bg-[#ffffff] p-1 shadow-lift',
              align === 'right' ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
              width,
            )}
          >
            {header}
            {items.map((it, i) =>
              it.divider ? (
                <div key={i} className="my-1 h-px bg-sand-200/80" />
              ) : it.heading ? (
                <div key={i} className="px-2.5 pb-1 pt-2 text-[12px] font-semibold text-sand-600">
                  {it.label}
                </div>
              ) : (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    it.onSelect?.();
                  }}
                  className={cx(
                    'flex w-full items-center gap-2.5 rounded-[3px] px-2.5 py-2 text-left text-[13.5px] transition',
                    it.danger ? 'text-red-600 hover:bg-red-50' : 'text-sand-800 hover:bg-sand-100',
                  )}
                >
                  {it.icon && <span className="flex h-4 w-4 items-center justify-center text-sand-500">{it.icon}</span>}
                  <span className="min-w-0 flex-1">{it.label}</span>
                  {it.hint && <span className="text-xs text-sand-600">{it.hint}</span>}
                  {it.checked && <span className="h-1.5 w-1.5 rounded-full bg-ember-500" />}
                </button>
              ),
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Toggle / Segmented / Tabs ─────────────────────────────────────────────

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        // The switch looks small, but the whole 44px around it can be tapped.
        "relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors before:absolute before:-inset-x-1 before:-inset-y-[11px] before:content-[''] disabled:opacity-50",
        checked ? 'bg-ember-500' : 'bg-sand-300',
      )}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 600, damping: 35 }}
        className={cx('h-[18px] w-[18px] rounded-full bg-white shadow', checked ? 'ml-[18px]' : 'ml-[2px]')}
      />
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  layoutId,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  size?: 'sm' | 'md';
  layoutId: string;
}) {
  /** One Tab stop for the group. The arrow keys move the choice, as they do in any set of radio buttons. */
  const onKey = (e: ReactKeyboardEvent<HTMLButtonElement>, at: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = (at + step + options.length) % options.length;
    onChange(options[to].value);
    (e.currentTarget.parentElement?.children[to] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="radiogroup" className="inline-flex rounded-[3px] border border-sand-200 bg-sand-100/80 p-0.5">
      {options.map((o, at) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={(e) => onKey(e, at)}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              'relative rounded-md font-medium transition-colors',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
              active ? 'text-sand-900' : 'text-sand-500 hover:text-sand-800',
            )}
          >
            {active && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-md bg-white shadow-card ring-1 ring-sand-200" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
  layoutId,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: ReactNode; count?: number | string; disabled?: boolean }[];
  layoutId: string;
}) {
  return (
    <div
      role="tablist"
      className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-sand-200 [scrollbar-width:none]"
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const open = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role=tab]:not(:disabled)')];
        const at = open.indexOf(e.target as HTMLButtonElement);
        if (!step || at < 0) return;
        e.preventDefault();
        const next = open[(at + step + open.length) % open.length];
        next.focus();
        next.click();
      }}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.value)}
            className={cx(
              'relative flex items-center gap-2 whitespace-nowrap px-3 pb-2.5 pt-1 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40',
              active ? 'text-sand-900' : 'text-sand-500 hover:text-sand-800',
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span className={cx('rounded-full px-1.5 text-[12px] tabular-nums', active ? 'bg-ember-100 text-ember-700' : 'bg-sand-200/70 text-sand-600')}>{t.count}</span>
            )}
            {active && <motion.span layoutId={layoutId} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-ember-500" />}
          </button>
        );
      })}
    </div>
  );
}

// ─── Skeleton / Empty ──────────────────────────────────────────────────────

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cx('relative overflow-hidden rounded-md bg-sand-200/60', className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  );
}

export function EmptyState({ icon, title, body, action, as: Heading = 'h2' }: { icon: ReactNode; title: string; body: string; action?: ReactNode; as?: 'h1' | 'h2' | 'h3' }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[5px] border border-sand-200 bg-white text-ember-500 shadow-card">{icon}</div>
      <Heading className="text-[19px] font-bold text-sand-900">{title}</Heading>
      <p className="mt-1 max-w-sm text-[15px] text-sand-700">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

// ─── Form field ────────────────────────────────────────────────────────────

export function Field({ label, hint, error, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-[14px] font-semibold text-sand-800">
        {label}
      </label>
      {children}
      {error ? <p role="alert" className="text-[13.5px] font-medium text-red-600">{error}</p> : hint ? <p className="text-[13.5px] text-sand-600">{hint}</p> : null}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? '⌘' : 'Ctrl';
