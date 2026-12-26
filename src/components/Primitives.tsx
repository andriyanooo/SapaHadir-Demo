import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  MapPinOff,
  RefreshCw,
  ShieldAlert,
  UserX,
  X,
  XCircle,
} from 'lucide-react';
import type { ApprovalStatus, AttendanceStatus, RiskFlag } from '../types';
import {
  APPROVAL_STATUS_LABEL,
  ATTENDANCE_STATUS_LABEL,
  RISK_FLAG_LABEL,
  getInitials,
} from '../lib/format';

// ---------- Button ----------
export type ButtonVariant = 'primary' | 'sapa' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-[10px] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed active:scale-[0.985]';
  const variants: Record<ButtonVariant, string> = {
    primary: 'bg-laut text-white hover:bg-laut-dalam',
    sapa: 'bg-sapa text-tinta hover:bg-sapa-gelap hover:text-white',
    secondary: 'bg-permukaan text-tinta border border-garis hover:bg-kanvas',
    ghost: 'text-tinta-lembut hover:text-tinta hover:bg-laut-lembut/60',
    danger: 'bg-bahaya text-white hover:bg-[#B91C1C]',
  };
  const sizes: Record<ButtonSize, string> = {
    sm: 'text-[13px] px-3 py-1.5 min-h-[36px]',
    md: 'text-[14px] px-4 py-2 min-h-[44px]',
    lg: 'text-[15px] px-6 py-3 min-h-[48px]',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : icon}
      {children}
    </button>
  );
};

// ---------- Inputs ----------
interface FieldWrapperProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
}

export const Field: React.FC<FieldWrapperProps> = ({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}) => (
  <div className="space-y-1.5">
    <label
      htmlFor={htmlFor}
      className="block text-[13px] font-semibold text-tinta"
    >
      {label}
      {required && <span className="text-bahaya ml-0.5">*</span>}
    </label>
    {children}
    {error ? (
      <p className="text-[13px] text-bahaya flex items-center gap-1" role="alert">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {error}
      </p>
    ) : hint ? (
      <p className="text-[12px] text-tinta-lembut">{hint}</p>
    ) : null}
  </div>
);

export const inputBaseClass =
  'w-full rounded-[10px] border bg-permukaan px-3.5 py-2.5 text-[15px] text-tinta placeholder:text-tinta-lembut/65 min-h-[44px] transition-colors duration-150 disabled:bg-kanvas disabled:text-tinta-lembut disabled:cursor-not-allowed';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }
>(({ className = '', hasError = false, ...rest }, ref) => (
  <input
    ref={ref}
    className={`${inputBaseClass} ${
      hasError ? 'border-bahaya focus-visible:outline-bahaya' : 'border-garis hover:border-garis-kuat focus:border-laut'
    } ${className}`}
    {...rest}
  />
));
Input.displayName = 'Input';

export const Select: React.FC<
  React.SelectHTMLAttributes<HTMLSelectElement> & { hasError?: boolean }
> = ({ className = '', hasError = false, children, ...rest }) => (
  <select
    className={`${inputBaseClass} ${
      hasError ? 'border-bahaya' : 'border-garis hover:border-garis-kuat focus:border-laut'
    } ${className}`}
    {...rest}
  >
    {children}
  </select>
);

export const Textarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { hasError?: boolean }
> = ({ className = '', hasError = false, ...rest }) => (
  <textarea
    className={`w-full rounded-[10px] border bg-permukaan px-3.5 py-2.5 text-[15px] text-tinta placeholder:text-tinta-lembut/65 min-h-[88px] transition-colors duration-150 disabled:bg-kanvas disabled:text-tinta-lembut ${
      hasError ? 'border-bahaya' : 'border-garis hover:border-garis-kuat focus:border-laut'
    } ${className}`}
    {...rest}
  />
);

// ---------- Status Badges (Always icon + text, never color alone) ----------
export const AttendanceStatusBadge: React.FC<{
  status: AttendanceStatus | 'NOT_CHECKED_IN';
}> = ({ status }) => {
  const config: Record<
    AttendanceStatus | 'NOT_CHECKED_IN',
    { cls: string; icon: React.ReactNode }
  > = {
    PRESENT: {
      cls: 'bg-sukses-lembut text-sukses',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    },
    LATE: {
      cls: 'bg-peringatan-lembut text-peringatan',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    },
    ABSENT: {
      cls: 'bg-bahaya-lembut text-bahaya',
      icon: <UserX className="w-3.5 h-3.5 shrink-0" />,
    },
    ON_LEAVE: {
      cls: 'bg-laut-lembut text-laut',
      icon: <CalendarOff className="w-3.5 h-3.5 shrink-0" />,
    },
    PENDING_REVIEW: {
      cls: 'bg-peringatan-lembut text-peringatan',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
    },
    OFFSITE_EXCEPTION: {
      cls: 'bg-sapa-lembut text-[#B84314]',
      icon: <MapPinOff className="w-3.5 h-3.5 shrink-0" />,
    },
    NOT_CHECKED_IN: {
      cls: 'bg-kanvas text-tinta-lembut',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    },
  };
  const cfg = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.icon}
      {ATTENDANCE_STATUS_LABEL[status]}
    </span>
  );
};

export const ApprovalStatusBadge: React.FC<{ status: ApprovalStatus }> = ({ status }) => {
  const map: Record<ApprovalStatus, { cls: string; icon: React.ReactNode }> = {
    PENDING: {
      cls: 'bg-peringatan-lembut text-peringatan',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    },
    APPROVED: {
      cls: 'bg-sukses-lembut text-sukses',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    },
    REJECTED: {
      cls: 'bg-bahaya-lembut text-bahaya',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
    },
    CANCELLED: {
      cls: 'bg-kanvas text-tinta-lembut',
      icon: <X className="w-3.5 h-3.5 shrink-0" />,
    },
  };
  const cfg = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] text-[12px] font-semibold whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.icon}
      {APPROVAL_STATUS_LABEL[status]}
    </span>
  );
};

export const RiskFlagBadge: React.FC<{ flag: RiskFlag }> = ({ flag }) => (
  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[12px] font-medium bg-peringatan-lembut text-peringatan whitespace-nowrap">
    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
    {RISK_FLAG_LABEL[flag]}
  </span>
);

// ---------- Surface Card ----------
export const Card: React.FC<
  React.HTMLAttributes<HTMLDivElement> & { flat?: boolean; padding?: 'none' | 'sm' | 'md' | 'lg' }
> = ({ flat = false, padding = 'md', className = '', children, ...rest }) => {
  const pad =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-4'
      : padding === 'lg'
      ? 'p-6 sm:p-7'
      : 'p-5';
  return (
    <div
      className={`bg-permukaan rounded-[16px] border border-garis ${
        flat ? '' : 'shadow-[var(--shadow-kartu)]'
      } ${pad} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};

// ---------- Page Header ----------
export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
    <div>
      <h1 className="text-[26px] sm:text-[28px] font-bold tracking-tight text-tinta leading-tight text-balance">
        {title}
      </h1>
      {subtitle && <p className="text-[15px] text-tinta-lembut mt-1">{subtitle}</p>}
    </div>
    {action && <div className="flex items-center gap-2 shrink-0 flex-wrap">{action}</div>}
  </div>
);

// ---------- Avatar ----------
export const Avatar: React.FC<{
  name: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'laut' | 'sapa' | 'soft';
}> = ({ name, size = 'md', tone = 'laut' }) => {
  const sz =
    size === 'sm'
      ? 'w-8 h-8 text-[12px]'
      : size === 'lg'
      ? 'w-12 h-12 text-[16px]'
      : 'w-10 h-10 text-[13px]';
  const colors =
    tone === 'sapa'
      ? 'bg-sapa text-tinta'
      : tone === 'soft'
      ? 'bg-laut-lembut text-laut'
      : 'bg-laut text-white';
  return (
    <div
      aria-hidden="true"
      className={`rounded-full font-bold inline-flex items-center justify-center shrink-0 ${sz} ${colors}`}
    >
      {getInitials(name)}
    </div>
  );
};

// ---------- Filter Chip & Tabs ----------
export const FilterChip: React.FC<{
  active: boolean;
  onClick: () => void;
  count?: number;
  children: React.ReactNode;
}> = ({ active, onClick, count, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-[13px] font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 min-h-[38px] cursor-pointer ${
      active
        ? 'bg-laut text-white'
        : 'bg-permukaan text-tinta-lembut border border-garis hover:bg-kanvas hover:text-tinta'
    }`}
  >
    {children}
    {typeof count === 'number' && (
      <span
        className={`tabular-nums text-[12px] px-1.5 py-0.5 rounded-[6px] ${
          active ? 'bg-white/20 text-white' : 'bg-kanvas text-tinta-lembut'
        }`}
      >
        {count}
      </span>
    )}
  </button>
);

export const Tabs: React.FC<{
  tabs: Array<{ id: string; label: string; count?: number }>;
  activeId: string;
  onChange: (id: string) => void;
}> = ({ tabs, activeId, onChange }) => (
  <div
    role="tablist"
    className="flex items-center gap-1 p-1 bg-permukaan border border-garis rounded-[12px] overflow-x-auto max-w-full"
  >
    {tabs.map((tab) => {
      const active = tab.id === activeId;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tab.id)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[8px] text-[13px] font-semibold whitespace-nowrap shrink-0 min-h-[38px] transition-colors duration-150 cursor-pointer ${
            active ? 'bg-laut text-white' : 'text-tinta-lembut hover:text-tinta hover:bg-kanvas'
          }`}
        >
          {tab.label}
          {typeof tab.count === 'number' && tab.count > 0 && (
            <span
              className={`tabular-nums text-[11px] px-1.5 py-0.5 rounded-[5px] ${
                active ? 'bg-sapa text-tinta' : 'bg-sapa-lembut text-[#B84314]'
              }`}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

// ---------- Skeleton ----------
export const Skeleton: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded-[8px] bg-garis/70 ${className}`} aria-hidden="true" />
);

// ---------- Empty & Error States ----------
export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6">
    <div className="w-12 h-12 rounded-[14px] bg-kanvas border border-garis flex items-center justify-center text-tinta-lembut mb-4">
      {icon || <Inbox className="w-6 h-6" />}
    </div>
    <h3 className="text-[16px] font-semibold text-tinta">{title}</h3>
    <p className="text-[14px] text-tinta-lembut mt-1 max-w-md">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  message: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-6 bg-bahaya-lembut/60 border border-bahaya/25 rounded-[16px]">
    <AlertTriangle className="w-7 h-7 text-bahaya mb-3" />
    <h3 className="text-[16px] font-semibold text-tinta">Data belum dapat dimuat</h3>
    <p className="text-[14px] text-tinta-lembut mt-1 max-w-md">{message}</p>
    {onRetry && (
      <Button
        variant="secondary"
        size="sm"
        className="mt-4"
        onClick={onRetry}
        icon={<RefreshCw className="w-4 h-4" />}
      >
        Coba lagi
      </Button>
    )}
  </div>
);

// ---------- Accessible Focus-Trapped Modal ----------
export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, size = 'md', footer, children }) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => panelRef.current?.focus(), 10);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  const maxW = size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-2xl' : 'max-w-lg';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-tinta/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full ${maxW} bg-permukaan rounded-[20px] shadow-[var(--shadow-popover)] border border-garis max-h-[90vh] flex flex-col animate-surface-in outline-none`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-garis">
          <div>
            <h2 className="text-[18px] font-bold text-tinta">{title}</h2>
            {subtitle && <p className="text-[13px] text-tinta-lembut mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="p-2 rounded-[10px] text-tinta-lembut hover:text-tinta hover:bg-kanvas transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-garis bg-kanvas/40 rounded-b-[20px] flex items-center justify-end gap-2.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------- Accessible Slide-Over Drawer ----------
export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: React.ReactNode;
  widthClass?: string;
  children: React.ReactNode;
}> = ({
  open,
  onClose,
  title,
  subtitle,
  footer,
  widthClass = 'max-w-lg',
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    window.setTimeout(() => panelRef.current?.focus(), 10);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prevFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-tinta/45"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full ${widthClass} bg-permukaan h-full shadow-[var(--shadow-popover)] border-l border-garis flex flex-col animate-drawer-in outline-none`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-garis">
          <div className="min-w-0">
            <h2 className="text-[18px] font-bold text-tinta truncate">{title}</h2>
            {subtitle && <p className="text-[13px] text-tinta-lembut mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel"
            className="p-2 rounded-[10px] text-tinta-lembut hover:text-tinta hover:bg-kanvas transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 py-5 overflow-y-auto flex-1">{children}</div>
        {footer && (
          <div className="px-6 py-4 border-t border-garis bg-kanvas/50 flex items-center justify-end gap-2.5 flex-wrap">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------- Confirm Dialog ----------
export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
  loading?: boolean;
}> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Ya, lanjutkan',
  variant = 'danger',
  loading = false,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Batal
        </Button>
        <Button variant={variant} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </>
    }
  >
    <p className="text-[15px] text-tinta-lembut leading-relaxed">{description}</p>
  </Modal>
);
