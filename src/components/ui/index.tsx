"use client";

import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/components/providers/language-provider";

/* -------------------------------------------------------------------------- */
/* Button                                                                      */
/* -------------------------------------------------------------------------- */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "secondary" | "outline" | "ghost" | "destructive" | "success" | "gold";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "md", loading, disabled, children, type = "button", ...props }, ref) => {
    const variants = {
      default: "bg-primary text-white hover:bg-primary-dark shadow-sm shadow-primary/20",
      secondary: "bg-navy text-white hover:bg-navy-light shadow-sm",
      outline: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
      ghost: "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      destructive: "bg-red-600 text-white hover:bg-red-700 shadow-sm",
      success: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm",
      gold: "bg-gold text-navy hover:bg-gold-dark shadow-sm shadow-gold/30",
    };
    const sizes = {
      sm: "h-8 px-3 text-xs font-semibold rounded-lg gap-1.5",
      md: "h-10 px-4 text-sm font-semibold rounded-xl gap-2",
      lg: "h-12 px-6 text-base font-semibold rounded-xl gap-2",
      icon: "h-10 w-10 rounded-xl",
    };
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

/* -------------------------------------------------------------------------- */
/* Card                                                                        */
/* -------------------------------------------------------------------------- */
export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("glass rounded-2xl border", className)} {...props} />;
}
export function CardHeader({
  className,
  title,
  icon,
  action,
  children,
}: {
  className?: string;
  title?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className={cn("px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-x-3 gap-y-2", className)}>
      {title ? (
        <h2 className="min-w-0 font-semibold text-slate-900 flex items-center gap-2 text-[15px]">
          {icon && <span className="text-primary shrink-0">{icon}</span>}
          <span className="min-w-0 break-words">{title}</span>
        </h2>
      ) : (
        children
      )}
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...props} />;
}

/* -------------------------------------------------------------------------- */
/* Badge + status chips                                                        */
/* -------------------------------------------------------------------------- */
export function Badge({
  className,
  variant = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: "default" | "outline" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-full border whitespace-nowrap",
        variant === "outline" ? "border-slate-300 text-slate-600" : "border-transparent",
        className
      )}
      {...props}
    />
  );
}

const STATUS_STYLES: Record<string, string> = {
  Received: "bg-slate-100 text-slate-700",
  Processing: "bg-amber-100 text-amber-800",
  Ready: "bg-emerald-100 text-emerald-800",
  Delivered: "bg-sky-100 text-sky-800",
  Unpaid: "bg-red-100 text-red-700",
  Partial: "bg-amber-100 text-amber-800",
  Paid: "bg-emerald-100 text-emerald-800",
  active: "bg-emerald-100 text-emerald-800",
  expired: "bg-red-100 text-red-700",
  Overdue: "bg-red-100 text-red-700",
  Requested: "bg-amber-100 text-amber-800",
  Declined: "bg-red-100 text-red-700",
};
const STATUS_DOT: Record<string, string> = {
  Received: "bg-slate-400",
  Processing: "bg-amber-500",
  Ready: "bg-emerald-500",
  Delivered: "bg-sky-500",
  Unpaid: "bg-red-500",
  Partial: "bg-amber-500",
  Paid: "bg-emerald-500",
  active: "bg-emerald-500",
  expired: "bg-red-500",
  Overdue: "bg-red-500",
  Requested: "bg-amber-500",
  Declined: "bg-red-500",
};

/** One badge for order status, payment status and subscription status (translated). */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { tStatus } = useLanguage();
  return (
    <Badge className={STATUS_STYLES[status] ?? "bg-slate-100 text-slate-600"}>
      <span className={cn("w-1.5 h-1.5 rounded-full", STATUS_DOT[status] ?? "bg-slate-400")} />
      {label ?? tStatus(status)}
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/* Form fields                                                                 */
/* -------------------------------------------------------------------------- */
const fieldBase =
  "w-full bg-white/80 border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary disabled:bg-slate-50 disabled:text-slate-500";

interface FieldProps {
  label?: string;
  hint?: string;
  error?: string;
}

function FieldWrap({ label, hint, error, id, className, children }: FieldProps & { id: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-slate-700">
          {label}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & FieldProps & { icon?: React.ReactNode; wrapperClassName?: string }
>(({ className, wrapperClassName, label, hint, error, icon, id, ...props }, ref) => {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} hint={hint} error={error} id={fid} className={wrapperClassName}>
      <div className="relative">
        {icon && <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">{icon}</span>}
        <input
          ref={ref}
          id={fid}
          className={cn(fieldBase, "h-11 px-3.5", icon && "pl-10", error && "border-red-400 focus:ring-red-200", className)}
          {...props}
        />
      </div>
    </FieldWrap>
  );
});
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps
>(({ className, label, hint, error, id, ...props }, ref) => {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} hint={hint} error={error} id={fid}>
      <textarea ref={ref} id={fid} rows={3} className={cn(fieldBase, "px-3.5 py-2.5 resize-none", className)} {...props} />
    </FieldWrap>
  );
});
Textarea.displayName = "Textarea";

export function Select({
  label,
  hint,
  error,
  options,
  className,
  wrapperClassName,
  id,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> &
  FieldProps & { options: { value: string; label: string }[]; wrapperClassName?: string }) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <FieldWrap label={label} hint={hint} error={error} id={fid} className={wrapperClassName}>
      <select id={fid} className={cn(fieldBase, "h-11 px-3 cursor-pointer", className)} {...props}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldWrap>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal (bottom sheet on phones)                                              */
/* -------------------------------------------------------------------------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  className,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  className?: string;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="theme-dark fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-black/60 backdrop-blur-[3px] animate-fade-in" onClick={onClose} />
      <div
        className={cn(
          "relative glass-strong w-full sm:max-w-lg max-h-[92vh] max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl animate-sheet-up",
          className
        )}
      >
        {title && (
          <div className="flex items-center justify-between px-4 sm:px-5 py-4 border-b border-slate-100 shrink-0">
            <h3 className="min-w-0 text-lg font-semibold text-slate-900 break-words">{title}</h3>
            <button onClick={onClose} aria-label="Close" className="shrink-0 ml-2 p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        )}
        <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden min-h-0">{children}</div>
        {footer && <div className="px-4 sm:px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 shrink-0 flex gap-3">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="outline" className="flex-1" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? "destructive" : "default"} className="flex-1" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs (scrollable pills)                                                     */
/* -------------------------------------------------------------------------- */
export function Tabs({
  tabs,
  activeTab,
  onChange,
  className,
}: {
  tabs: { value: string; label: string; count?: number; alert?: boolean }[];
  activeTab: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full no-scrollbar", className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={activeTab === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            "px-3.5 py-2 text-sm font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer",
            activeTab === tab.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span
              className={cn(
                "ml-1.5 px-1.5 py-0.5 text-xs rounded-full tabular-nums",
                tab.alert && tab.count ? "bg-gold text-navy font-bold order-blink" : activeTab === tab.value ? "bg-primary/10 text-primary" : "bg-slate-200 text-slate-500"
              )}
            >
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Feedback: spinner, skeleton, empty state, page header, stat                 */
/* -------------------------------------------------------------------------- */
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("animate-spin text-primary w-5 h-5", className)} aria-label="Loading" />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-slate-200/70", className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
      {icon && <div className="mb-4 w-16 h-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">{icon}</div>}
      <h3 className="text-base font-semibold text-slate-800 mb-1">{title}</h3>
      {description && <p className="text-sm text-slate-500 max-w-sm">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight break-words">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon,
  tone = "primary",
  hint,
  href,
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ReactNode;
  tone?: "primary" | "emerald" | "amber" | "violet" | "red";
  hint?: string;
  href?: string;
}) {
  const tones = {
    primary: "bg-sky-100 text-sky-700",
    emerald: "bg-emerald-100 text-emerald-700",
    amber: "bg-amber-100 text-amber-700",
    violet: "bg-violet-100 text-violet-700",
    red: "bg-red-100 text-red-700",
  };
  const inner = (
    <Card className={cn("p-3.5 sm:p-4 h-full", href && "hover:border-primary/40 hover:shadow-md transition-all")}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2">
        <div className={cn("p-2 sm:p-2.5 rounded-xl shrink-0 self-start sm:order-2", tones[tone])}>{icon}</div>
        <div className="min-w-0 sm:order-1">
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 uppercase tracking-wide leading-tight break-words">{label}</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tabular-nums break-words">{value}</p>
          {hint && <p className="text-xs text-slate-400 mt-0.5">{hint}</p>}
        </div>
      </div>
    </Card>
  );
  return href ? (
    <a href={href} className="block">
      {inner}
    </a>
  ) : (
    inner
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  return (
    <div
      className={cn(
        "w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-blue-700 text-white text-xs font-bold flex items-center justify-center shrink-0",
        className
      )}
      aria-hidden
    >
      {initials}
    </div>
  );
}

export function Logo({
  className,
  dark = false,
  size = "md",
  tagline = false,
}: {
  className?: string;
  dark?: boolean;
  size?: "sm" | "md" | "lg";
  tagline?: boolean;
}) {
  const px = size === "lg" ? 52 : size === "sm" ? 30 : 40;
  const text = size === "lg" ? "text-[2rem]" : size === "sm" ? "text-lg" : "text-2xl";
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Image src="/logo-icon.png" alt="" width={px} height={px} priority className="shrink-0 rounded-[22%]" style={{ width: px, height: px }} />
      <span className="flex flex-col leading-none">
        <span className={cn("font-extrabold tracking-tight", text, dark ? "text-white" : "text-navy")} style={{ fontFamily: "var(--font-brand)" }}>
          Wash<span className={dark ? "text-sky-400" : "text-primary"}>Desk</span>
        </span>
        {tagline && (
          <span className={cn("mt-1.5 text-[10px] font-medium uppercase tracking-[0.22em]", dark ? "text-gold-light/80" : "text-slate-500")}>
            Laundry · Dry Clean · Press
          </span>
        )}
      </span>
    </span>
  );
}
