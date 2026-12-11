import React, { useState } from 'react';
import { X, Info, CheckCircle2, AlertTriangle, AlertCircle } from 'lucide-react';
import { PresenceStatus } from '../../types';
import { getPresenceMeta } from '../../utils/helpers';
import { useAppStore } from '../../stores/useAppStore';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span className="w-7 h-7 rounded-md bg-[#982D35] flex items-center justify-center shrink-0">
        <svg
          viewBox="0 0 24 24"
          className="w-4 h-4 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="1.5" />
          <path d="M9 3v18M15 11h6" />
        </svg>
      </span>
      {!compact && (
        <span className="font-display text-[15px] font-semibold tracking-tight text-[#252827] dark:text-[#F2F1ED] whitespace-nowrap">
          NEUVO <span className="text-[#982D35]">HQ</span>
        </span>
      )}
    </span>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg whitespace-nowrap shrink-0 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#982D35]/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
  const variants = {
    primary: 'bg-[#982D35] text-white hover:bg-[#7E242B]',
    secondary:
      'bg-[#F5DADC] text-[#982D35] hover:bg-[#ecc7ca] dark:bg-[#982D35]/25 dark:text-[#F5DADC] dark:hover:bg-[#982D35]/35',
    outline:
      'border border-[#E5E2DC] dark:border-[#2D302D] bg-white dark:bg-[#1B1D1B] text-[#252827] dark:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724]',
    ghost:
      'text-[#777C78] dark:text-[#9EA39E] hover:text-[#252827] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724]',
    danger: 'bg-[#D84A4A] text-white hover:bg-[#be3b3b]',
  };
  const sizes = {
    sm: 'text-xs px-3 py-1.5 min-h-[32px]',
    md: 'text-sm px-4 py-2 min-h-[38px]',
    lg: 'text-sm px-5 py-2.5 min-h-[42px]',
  };
  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Card({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch ${className}`}
    >
      {children}
    </div>
  );
}

export function PresenceLabel({ status }: { status: PresenceStatus | string }) {
  const meta = getPresenceMeta(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
      <span>{meta.label}</span>
    </span>
  );
}

export function Avatar({
  initials,
  src,
  alt = 'Team member portrait',
  color = '#982D35',
  status,
  size = 'md',
}: {
  initials: string;
  src?: string;
  alt?: string;
  color?: string;
  status?: PresenceStatus | string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizes = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-9 h-9 text-xs',
    lg: 'w-12 h-12 text-sm',
  };

  const dotSizes = {
    xs: 'w-2 h-2',
    sm: 'w-2.5 h-2.5',
    md: 'w-2.5 h-2.5',
    lg: 'w-3 h-3',
  };

  const showImg = Boolean(src && !imgFailed);
  const statusMeta = status ? getPresenceMeta(status) : null;

  return (
    <div className="relative inline-flex shrink-0">
      {showImg ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${sizes[size]} rounded-full object-cover ring-1 ring-[#E5E2DC] dark:ring-[#2D302D] bg-[#ECE9E2]`}
        />
      ) : (
        <div
          style={{ backgroundColor: color }}
          className={`${sizes[size]} rounded-full text-white font-semibold flex items-center justify-center tracking-wide select-none`}
        >
          {initials}
        </div>
      )}
      {statusMeta && (
        <span
          title={statusMeta.label}
          className={`absolute -bottom-0.5 -right-0.5 ${dotSizes[size]} rounded-full ring-2 ring-white dark:ring-[#1B1D1B] ${statusMeta.dotClass}`}
        />
      )}
    </div>
  );
}

export function DemoIndicator({
  label = 'Frontend prototype — local browser simulation',
}: {
  label?: string;
}) {
  return (
    <div className="inline-flex items-center gap-2 text-xs text-[#982D35] dark:text-[#F5DADC]">
      <Info className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#252827]/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${maxWidth} bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch-float overflow-hidden`}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-[#E5E2DC] dark:border-[#2D302D]">
          <div>
            <h3 id="modal-title" className="text-base font-semibold text-[#252827] dark:text-[#F2F1ED]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#777C78] hover:text-[#252827] dark:hover:text-[#F2F1ED] hover:bg-[#F3F1EC] dark:hover:bg-[#242724] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#E5E2DC] dark:border-[#2D302D] rounded-xl bg-white dark:bg-[#1B1D1B]">
      <div className="w-10 h-10 rounded-lg bg-[#F3F1EC] dark:bg-[#242724] flex items-center justify-center text-[#777C78] dark:text-[#9EA39E] mb-3">
        {icon}
      </div>
      <h4 className="text-sm font-semibold text-[#252827] dark:text-[#F2F1ED]">{title}</h4>
      <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ToastContainer() {
  const { toasts, dismissToast } = useAppStore();
  if (toasts.length === 0) return null;

  const iconFor = (variant: 'default' | 'success' | 'warning' | 'danger') => {
    if (variant === 'success')
      return <CheckCircle2 className="w-4 h-4 text-[#23865B] shrink-0 mt-0.5" />;
    if (variant === 'warning')
      return <AlertTriangle className="w-4 h-4 text-[#D99A35] shrink-0 mt-0.5" />;
    if (variant === 'danger')
      return <AlertCircle className="w-4 h-4 text-[#D84A4A] shrink-0 mt-0.5" />;
    return <Info className="w-4 h-4 text-[#982D35] shrink-0 mt-0.5" />;
  };

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="bg-white dark:bg-[#1B1D1B] border border-[#E5E2DC] dark:border-[#2D302D] rounded-xl shadow-arch-float p-3.5 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {iconFor(t.variant)}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#252827] dark:text-[#F2F1ED]">{t.title}</p>
              {t.description && (
                <p className="text-xs text-[#777C78] dark:text-[#9EA39E] mt-0.5">{t.description}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            className="text-[#777C78] hover:text-[#252827] dark:hover:text-[#F2F1ED] shrink-0 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
