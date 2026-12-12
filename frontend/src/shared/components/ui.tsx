import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  MoreHorizontal,
  X,
} from 'lucide-react';

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

/* ========================= SectionLabel ========================= */

export interface SectionLabelProps {
  children: ReactNode;
  className?: string;
}

export function SectionLabel({ children, className }: SectionLabelProps) {
  return (
    <div
      className={cn(
        'text-[12px] leading-[1.43] font-normal text-[#72706b]',
        className
      )}
    >
      {children}
    </div>
  );
}

/* ========================= PillChip ========================= */

export interface PillChipProps {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  icon?: ReactNode;
  count?: number;
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}

export function PillChip({
  active = false,
  onClick,
  children,
  icon,
  count,
  className,
  disabled = false,
  type = 'button',
}: PillChipProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[14px] leading-[1.43] font-normal whitespace-nowrap transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#016a71]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[#faf8f5]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        active
          ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
          : 'border-[#d1d1cd] bg-transparent text-[#27251e] hover:bg-[#f2efe9]',
        className
      )}
    >
      {icon ? (
        <span className="inline-flex shrink-0 items-center">{icon}</span>
      ) : null}
      <span>{children}</span>
      {typeof count === 'number' ? (
        <span
          className={cn(
            'text-[11px] leading-[1.43] tabular-nums',
            active ? 'text-[#faf8f5]/85' : 'text-[#92918b]'
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

/* ========================= PageHeader ========================= */

export interface PageHeaderProps {
  title: string;
  description?: string;
  step?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  step,
  badge,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-4 border-b border-[#e5e3de] pb-4 sm:flex-row sm:items-start sm:justify-between',
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {step ? (
          <div className="text-[12px] leading-[1.43] font-normal text-[#92918b]">
            {step}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[22px] leading-[1.35] font-medium text-[#27251e]">
            {title}
          </h1>
          {badge}
        </div>
        {description ? (
          <p className="max-w-2xl text-[14px] leading-[1.43] font-normal text-[#72706b]">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

/* ========================= Card ========================= */

export interface CardProps {
  children: ReactNode;
  title?: string;
  description?: string;
  actions?: ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  highlighted?: boolean;
  className?: string;
  onClick?: () => void;
  id?: string;
}

const CARD_PADDING_CLASSES: Record<NonNullable<CardProps['padding']>, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

export function Card({
  children,
  title,
  description,
  actions,
  padding = 'md',
  highlighted = false,
  className,
  onClick,
  id,
}: CardProps) {
  const hasHeader = Boolean(title || description || actions);

  return (
    <section
      id={id}
      onClick={onClick}
      className={cn(
        'rounded-[16px] border bg-[#fdfbfa] shadow-subtle transition-colors',
        highlighted
          ? 'border-[#016a71]/55 ring-1 ring-[#016a71]/25'
          : 'border-[#e5e3de] hover:border-[#d1d1cd]',
        onClick && 'cursor-pointer',
        className
      )}
    >
      {hasHeader ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5e3de] px-4 py-3">
          <div className="min-w-0">
            {title ? (
              <h2 className="text-[14px] leading-[1.43] font-medium text-[#27251e]">
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="mt-0.5 text-[12px] leading-[1.43] font-normal text-[#72706b]">
                {description}
              </p>
            ) : null}
          </div>
          {actions ? (
            <div className="flex shrink-0 items-center gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      <div className={CARD_PADDING_CLASSES[padding]}>{children}</div>
    </section>
  );
}

/* ========================= Badge ========================= */

export type BadgeVariant =
  | 'default'
  | 'teal'
  | 'ink'
  | 'indigo'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'slate'
  | 'sky';

export interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

const MONOCHROME_BADGE =
  'bg-[#f2efe9] text-[#72706b] border border-[#d1d1cd]';
const TEAL_BADGE = 'bg-[#016a71] text-[#faf8f5] border border-[#016a71]';
const INK_BADGE = 'bg-[#27251e] text-[#faf8f5] border border-[#27251e]';
const RUST_BADGE = 'bg-[#f7f0eb] text-[#9a3412] border border-[#dec7ba]';

const BADGE_VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: MONOCHROME_BADGE,
  slate: MONOCHROME_BADGE,
  sky: MONOCHROME_BADGE,
  emerald: MONOCHROME_BADGE,
  amber: MONOCHROME_BADGE,
  teal: TEAL_BADGE,
  indigo: TEAL_BADGE,
  ink: INK_BADGE,
  rose: RUST_BADGE,
};

const BADGE_DOT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-[#72706b]',
  slate: 'bg-[#72706b]',
  sky: 'bg-[#72706b]',
  emerald: 'bg-[#72706b]',
  amber: 'bg-[#72706b]',
  teal: 'bg-[#faf8f5]',
  indigo: 'bg-[#faf8f5]',
  ink: 'bg-[#faf8f5]',
  rose: 'bg-[#9a3412]',
};

export function Badge({
  children,
  variant = 'default',
  size = 'sm',
  dot = false,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
        size === 'sm'
          ? 'px-2.5 py-0.5 text-[11px] leading-[1.43]'
          : 'px-3 py-0.5 text-[12px] leading-[1.43]',
        BADGE_VARIANT_CLASSES[variant],
        className
      )}
    >
      {dot ? (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', BADGE_DOT_CLASSES[variant])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}

/* ========================= Button ========================= */

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger'
  | 'success';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const INK_FILLED_BUTTON =
  'rounded-[12px] border border-[#27251e] bg-[#27251e] text-[#faf8f5] hover:bg-[#000000] hover:border-[#000000]';
const GHOST_BORDERED_BUTTON =
  'rounded-[6px] border border-[#d1d1cd] bg-transparent text-[#72706b] hover:bg-[#f2efe9] hover:text-[#27251e]';

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: INK_FILLED_BUTTON,
  success: INK_FILLED_BUTTON,
  secondary: GHOST_BORDERED_BUTTON,
  outline: GHOST_BORDERED_BUTTON,
  ghost:
    'rounded-[6px] border border-transparent bg-transparent text-[#72706b] hover:bg-[#f2efe9] hover:text-[#27251e]',
  danger:
    'rounded-[6px] border border-[#dec7ba] bg-transparent text-[#9a3412] hover:bg-[#f7f0eb]',
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[12px] leading-[1.43] gap-1',
  sm: 'h-8 px-3 text-[12px] leading-[1.43] gap-1.5',
  md: 'h-9 px-3.5 text-[14px] leading-[1.43] gap-2',
  lg: 'h-10 px-4 text-[14px] leading-[1.43] gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-normal transition-colors whitespace-nowrap',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#016a71]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[#faf8f5]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        BUTTON_VARIANT_CLASSES[variant],
        BUTTON_SIZE_CLASSES[size],
        className
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
      ) : icon ? (
        <span className="inline-flex shrink-0 items-center">{icon}</span>
      ) : null}
      {children}
    </button>
  );
}

/* ========================= Modal ========================= */

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  footer?: ReactNode;
  children: ReactNode;
}

const MODAL_SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  '2xl': 'max-w-5xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'lg',
  footer,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cf-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#27251e]/25 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={cn(
          'relative z-10 flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[16px] border border-[#d1d1cd] bg-[#faf8f5] shadow-subtle',
          MODAL_SIZE_CLASSES[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e3de] px-6 py-4">
          <div className="min-w-0">
            <h3
              id="cf-modal-title"
              className="text-[16px] leading-[1.5] font-medium text-[#27251e]"
            >
              {title}
            </h3>
            {description ? (
              <p className="mt-1 text-[12px] leading-[1.43] font-normal text-[#72706b]">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="rounded-[6px] p-1.5 text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#e5e3de] bg-[#f4f1ea]/70 px-6 py-3.5">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ========================= EmptyState ========================= */

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#d1d1cd] bg-[#fdfbfa] px-6 py-12 text-center',
        className
      )}
    >
      {icon ? (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#f4f1ea] text-[#72706b]">
          {icon}
        </div>
      ) : null}
      <h3 className="text-[14px] leading-[1.43] font-medium text-[#27251e]">
        {title}
      </h3>
      {description ? (
        <p className="mt-1.5 max-w-md text-[12px] leading-[1.43] font-normal text-[#72706b]">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/* ========================= NoticeBanner ========================= */

export type NoticeVariant = 'info' | 'warning' | 'success' | 'error';

export interface NoticeBannerProps {
  variant?: NoticeVariant;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const NOTICE_STYLES: Record<
  NoticeVariant,
  { container: string; icon: typeof Info; iconColor: string }
> = {
  info: {
    container: 'border-[#d1d1cd] bg-[#fdfbfa] text-[#27251e]',
    icon: Info,
    iconColor: 'text-[#72706b]',
  },
  warning: {
    container: 'border-[#d1d1cd] bg-[#f4f1ea] text-[#27251e]',
    icon: AlertTriangle,
    iconColor: 'text-[#72706b]',
  },
  success: {
    container: 'border-[#d1d1cd] bg-[#f4f1ea] text-[#27251e]',
    icon: CheckCircle2,
    iconColor: 'text-[#27251e]',
  },
  error: {
    container: 'border-[#dec7ba] bg-[#f7f0eb] text-[#9a3412]',
    icon: AlertCircle,
    iconColor: 'text-[#9a3412]',
  },
};

export function NoticeBanner({
  variant = 'info',
  title,
  children,
  action,
  onDismiss,
  className,
}: NoticeBannerProps) {
  const style = NOTICE_STYLES[variant];
  const Icon = style.icon;

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-[12px] border px-4 py-3 text-[12px] leading-[1.43] font-normal',
        style.container,
        className
      )}
    >
      <Icon
        className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconColor)}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium">{title}</p> : null}
        <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭提示"
          className="shrink-0 rounded-[6px] p-1 opacity-70 transition-opacity hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/* ========================= ScoreBar ========================= */

export interface ScoreBarProps {
  label: string;
  score: number;
  max?: number;
  tone?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'auto';
  className?: string;
}

export function ScoreBar({
  label,
  score,
  max = 100,
  className,
}: ScoreBarProps) {
  const clamped = Math.max(0, Math.min(score, max));
  const percent = max > 0 ? Math.round((clamped / max) * 100) : 0;

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between text-[12px] leading-[1.43]">
        <span className="font-normal text-[#72706b]">{label}</span>
        <span className="font-medium tabular-nums text-[#27251e]">
          {Math.round(clamped)}
        </span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-[#d1d1cd]">
        <div
          className="h-full rounded-full bg-[#27251e] transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/* ========================= ActionMenu ========================= */

export interface ActionMenuItem {
  label: string;
  hint?: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}

export interface ActionMenuProps {
  items: ActionMenuItem[];
  ariaLabel?: string;
  align?: 'left' | 'right';
  size?: 'xs' | 'sm';
  triggerClassName?: string;
}

export function ActionMenu({
  items,
  ariaLabel = '更多操作',
  align = 'right',
  size = 'sm',
  triggerClassName,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const visibleItems = items.filter((item) => !item.hidden);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (visibleItems.length === 0) {
    return null;
  }

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          'inline-flex items-center justify-center rounded-[6px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#016a71]/35',
          size === 'xs' ? 'h-7 w-7' : 'h-8 w-8',
          open && 'bg-[#f2efe9] text-[#27251e]',
          triggerClassName
        )}
      >
        <MoreHorizontal
          className={size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4'}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(
            'absolute top-full z-40 mt-1.5 min-w-[148px] rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] py-1 shadow-subtle',
            align === 'left' ? 'left-0' : 'right-0'
          )}
        >
          {visibleItems.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={(event) => {
                event.stopPropagation();
                if (item.disabled) return;
                setOpen(false);
                item.onClick();
              }}
              className={cn(
                'flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-[12px] leading-[1.45] font-normal transition-colors disabled:cursor-not-allowed disabled:opacity-45',
                item.danger
                  ? 'text-[#9a3412] hover:bg-[#f7f0eb]'
                  : 'text-[#27251e] hover:bg-[#f2efe9]'
              )}
            >
              <span className="truncate">{item.label}</span>
              {item.hint ? (
                <span className="shrink-0 text-[11px] text-[#92918b]">
                  {item.hint}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* ========================= UnderlineTabs ========================= */

export interface UnderlineTabItem {
  value: string;
  label: string;
  count?: number;
}

export interface UnderlineTabsProps {
  items: UnderlineTabItem[];
  value: string;
  onChange: (value: string) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function UnderlineTabs({
  items,
  value,
  onChange,
  size = 'md',
  className,
}: UnderlineTabsProps) {
  return (
    <div
      role="tablist"
      className={cn('flex flex-wrap items-center gap-4', className)}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap transition-colors focus-visible:outline-none',
              size === 'sm'
                ? 'py-1.5 text-[12px] leading-[1.4]'
                : 'py-2 text-[14px] leading-[1.4]',
              active
                ? 'border-[#27251e] font-medium text-[#27251e]'
                : 'border-transparent font-normal text-[#72706b] hover:text-[#27251e]'
            )}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' ? (
              <span className="text-[11px] font-normal tabular-nums text-[#92918b]">
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
