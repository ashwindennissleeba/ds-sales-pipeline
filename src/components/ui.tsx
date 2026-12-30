import clsx from 'clsx';
import { Loader2, Inbox, X } from 'lucide-react';
import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { PRIORITIES, STAGE_MAP, STATUS_COLORS, label } from '../lib/constants';
import { useI18n } from '../lib/i18n';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'red';
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode }>(
  ({ variant = 'primary', size = 'md', loading, icon, className, children, disabled, ...p }, ref) => (
    <button ref={ref} disabled={disabled || loading} {...p}
      className={clsx('inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-red/50 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-sm',
        variant === 'primary' && 'bg-navy-900 text-white hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500',
        variant === 'red' && 'bg-brand-red text-white hover:bg-brand-redDark',
        variant === 'secondary' && 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-navy-800',
        variant === 'danger' && 'bg-red-600 text-white hover:bg-red-700',
        variant === 'ghost' && 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800',
        className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  ));

export const inputCls = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-100 dark:placeholder-slate-500 disabled:opacity-60';
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} {...p} className={clsx(inputCls, className)} />);
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => <textarea ref={ref} rows={3} {...p} className={clsx(inputCls, className)} />);
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => <select ref={ref} {...p} className={clsx(inputCls, 'pe-8', className)}>{children}</select>);

export function Field({ label: l, required, children, hint, className }: { label: string; required?: boolean; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={clsx('block', className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">{l}{required && <span className="text-brand-red"> *</span>}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  );
}

export function Card({ children, className, title, actions, padded = true }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode; padded?: boolean }) {
  return (
    <div className={clsx('rounded-xl border border-slate-200/80 bg-white shadow-card dark:border-navy-800 dark:bg-navy-900', className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-navy-800">
          <h3 className="text-sm font-semibold text-navy-900 dark:text-white">{title}</h3>
          <div className="flex items-center gap-2">{actions}</div>
        </div>
      )}
      <div className={clsx(padded && 'p-4')}>{children}</div>
    </div>
  );
}

export function Badge({ children, className, color }: { children: ReactNode; className?: string; color?: string }) {
  return <span className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium', className)} style={color ? { backgroundColor: `${color}1f`, color } : undefined}>{children}</span>;
}
export function StageBadge({ stage }: { stage: string }) {
  const { pick } = useI18n(); const s = STAGE_MAP[stage];
  if (!s) return <Badge>{stage}</Badge>;
  return <Badge color={s.color}><span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />{pick(s.en, s.ar)}</Badge>;
}
export function PriorityBadge({ priority }: { priority: string }) {
  const { pick } = useI18n(); const p = PRIORITIES.find((x) => x.key === priority);
  return <Badge className={p?.cls}>{p ? pick(p.en, p.ar) : priority}</Badge>;
}
export function StatusBadge({ status }: { status: string }) {
  return <Badge className={STATUS_COLORS[status] ?? 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}>{label(status)}</Badge>;
}

export const Spinner = ({ className }: { className?: string }) => <Loader2 className={clsx('h-5 w-5 animate-spin text-navy-500', className)} />;
export const PageLoader = () => <div className="flex h-64 items-center justify-center"><Spinner className="h-7 w-7" /></div>;

export function EmptyState({ title, children, icon }: { title?: string; children?: ReactNode; icon?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-slate-500">
      {icon ?? <Inbox className="h-9 w-9 text-slate-300 dark:text-navy-600" />}
      <p className="text-sm font-medium">{title ?? t('noData')}</p>
      {children}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: ReactNode }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-navy-800">
      {tabs.map((t) => (
        <button key={t.key} onClick={() => onChange(t.key)}
          className={clsx('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition',
            value === t.key ? 'border-brand-red text-navy-900 dark:text-white' : 'border-transparent text-slate-500 hover:text-navy-800 dark:hover:text-slate-200')}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={clsx('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl dark:bg-navy-900 sm:rounded-2xl',
        size === 'sm' && 'sm:max-w-md', size === 'md' && 'sm:max-w-2xl', size === 'lg' && 'sm:max-w-4xl', size === 'xl' && 'sm:max-w-6xl')}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-navy-800">
          <h2 className="text-base font-semibold text-navy-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-navy-800" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3 dark:border-navy-800">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Stat({ label: l, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{l}</div>
      <div className="text-sm font-semibold text-navy-900 dark:text-slate-100">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}
