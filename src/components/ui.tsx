"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/* ------------------------------------------------------------------ icons */

type IconName =
  | "upload" | "chart" | "spark" | "trash" | "download" | "search" | "user" | "layers"
  | "shield" | "book" | "refresh" | "close" | "check" | "alert" | "arrow" | "table"
  | "broom" | "brain" | "doc" | "gauge" | "grid" | "play" | "logout" | "plus" | "clock" | "link";

const PATHS: Record<IconName, ReactNode> = {
  upload: <><path d="M12 16V4m0 0L7 9m5-5 5 5" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></>,
  chart: <><path d="M4 20V10m5 10V4m5 16v-7m5 7V8" /></>,
  spark: <><path d="M12 3v4m0 10v4M3 12h4m10 0h4M6.3 6.3l2.8 2.8m5.8 5.8 2.8 2.8m0-11.4-2.8 2.8M9.1 14.9l-2.8 2.8" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3" /></>,
  download: <><path d="M12 4v12m0 0 5-5m-5 5-5-5" /><path d="M4 19h16" /></>,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5M3 17l9 5 9-5" /></>,
  shield: <><path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2V5Z" /><path d="M8 3v18" /></>,
  refresh: <><path d="M20 12a8 8 0 1 1-2.3-5.7" /><path d="M20 4v5h-5" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  check: <><path d="m5 13 4 4L19 7" /></>,
  alert: <><path d="M12 4 2.5 20h19L12 4Z" /><path d="M12 10v5m0 3h.01" /></>,
  arrow: <><path d="M5 12h14m0 0-6-6m6 6-6 6" /></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10" /></>,
  broom: <><path d="M14 4 8 10m0 0 3 3m-3-3-5 5c-1 2 1 5 3 5l5-5m0 0 4-4" /><path d="M13 13h4" /></>,
  brain: <><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8A3 3 0 0 0 8 18a3 3 0 0 0 4 1V5a2 2 0 0 0-3-1Z" /><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8A3 3 0 0 1 16 18a3 3 0 0 1-4 1" /></>,
  doc: <><path d="M6 3h8l4 4v14H6V3Z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
  gauge: <><path d="M4 18a8 8 0 1 1 16 0" /><path d="m12 14 4-4" /><circle cx="12" cy="18" r="1.5" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  play: <><path d="M7 4.5v15l13-7.5-13-7.5Z" /></>,
  logout: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 8 6 12l4 4M6 12h9" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1" /></>,
};

export function Icon({ name, className = "h-4 w-4", strokeWidth = 1.7 }: { name: IconName; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/* ----------------------------------------------------------------- button */

type ButtonVariant = "primary" | "outline" | "ghost" | "danger" | "subtle";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "lg";
  icon?: IconName;
  loading?: boolean;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: "bg-signal text-ink-950 hover:bg-[#4ce9cd] shadow-[0_10px_30px_-14px_rgba(47,224,192,0.8)] font-semibold",
  outline: "border border-line bg-ink-850/60 text-mist-100 hover:border-signal/60 hover:text-white",
  ghost: "text-mist-300 hover:text-white hover:bg-white/5",
  danger: "border border-rose/40 bg-rose/10 text-rose hover:bg-rose/20",
  subtle: "bg-white/6 text-mist-100 hover:bg-white/12 border border-white/10",
};

export function Button({ variant = "primary", size = "md", icon, loading, className, children, disabled, ...rest }: ButtonProps) {
  const sizes = { sm: "h-8 px-3 text-xs gap-1.5", md: "h-10 px-4 text-sm gap-2", lg: "h-12 px-6 text-sm gap-2" }[size];
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center rounded-lg transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-45 active:scale-[0.98]",
        VARIANT_CLASS[variant],
        sizes,
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Spinner className="h-3.5 w-3.5" /> : icon ? <Icon name={icon} className={size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4"} /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn("animate-spin", className)} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.22" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/* ------------------------------------------------------------------- card */

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("surface", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: IconName }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line-soft px-5 py-4">
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line bg-ink-800 text-signal">
            <Icon name={icon} className="h-4 w-4" />
          </span>
        ) : null}
        <div className="min-w-0">
          <h3 className="heading truncate text-sm font-semibold text-mist-50">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs leading-relaxed text-mist-400">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ badge */

export type Tone = "neutral" | "signal" | "amber" | "rose" | "sky" | "violet" | "lime";

const TONE_CLASS: Record<Tone, string> = {
  neutral: "border-white/12 bg-white/6 text-mist-300",
  signal: "border-signal/35 bg-signal/12 text-signal",
  amber: "border-amber/35 bg-amber/12 text-amber",
  rose: "border-rose/35 bg-rose/12 text-rose",
  sky: "border-sky/35 bg-sky/12 text-sky",
  violet: "border-violet/35 bg-violet/12 text-violet",
  lime: "border-lime/35 bg-lime/12 text-lime",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide", TONE_CLASS[tone], className)}>
      {children}
    </span>
  );
}

export function severityTone(severity: string): Tone {
  switch (severity) {
    case "critical":
      return "rose";
    case "warning":
      return "amber";
    case "positive":
      return "signal";
    default:
      return "sky";
  }
}

/* ------------------------------------------------------------------- stat */

export function Stat({ label, value, hint, icon, tone = "signal", progress }: { label: string; value: ReactNode; hint?: ReactNode; icon?: IconName; tone?: Tone; progress?: number }) {
  return (
    <div className="surface-flat relative overflow-hidden px-4 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-mist-400">{label}</p>
        {icon ? (
          <span className={cn("grid h-7 w-7 place-items-center rounded-md border", TONE_CLASS[tone])}>
            <Icon name={icon} className="h-3.5 w-3.5" />
          </span>
        ) : null}
      </div>
      <p className="num mt-2 text-2xl font-semibold text-mist-50">{value}</p>
      {hint ? <p className="mt-1 text-xs leading-relaxed text-mist-400">{hint}</p> : null}
      {typeof progress === "number" ? <ProgressBar value={progress} tone={tone} className="mt-3" /> : null}
    </div>
  );
}

export function ProgressBar({ value, tone = "signal", className, max = 100 }: { value: number; tone?: Tone; className?: string; max?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const barTone: Record<Tone, string> = {
    neutral: "bg-mist-400",
    signal: "bg-signal",
    amber: "bg-amber",
    rose: "bg-rose",
    sky: "bg-sky",
    violet: "bg-violet",
    lime: "bg-lime",
  };
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-white/8", className)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cn("h-full rounded-full transition-[width] duration-700 ease-out", barTone[tone])} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ------------------------------------------------------------------ forms */

export function Field({ label, hint, error, children, required }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1 text-xs font-medium text-mist-300">
        {label}
        {required ? <span className="text-rose">*</span> : null}
      </span>
      {children}
      {hint && !error ? <span className="mt-1 block text-[11px] leading-relaxed text-mist-500">{hint}</span> : null}
      {error ? (
        <span className="mt-1 flex items-center gap-1 text-[11px] text-rose">
          <Icon name="alert" className="h-3 w-3" /> {error}
        </span>
      ) : null}
    </label>
  );
}

const CONTROL = "w-full rounded-lg border border-line bg-ink-850/80 px-3 text-sm text-mist-100 placeholder:text-mist-500 transition-colors focus:border-signal/60 focus:outline-none";

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cn(CONTROL, "h-10", invalid && "border-rose/60", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL, "min-h-[84px] py-2 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, "h-10 appearance-none bg-[length:14px] pr-8", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%237b8fae' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center" }} {...rest}>
      {children}
    </select>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-5 w-9 shrink-0 rounded-full border transition-colors", checked ? "border-signal/60 bg-signal/30" : "border-line bg-ink-800")}
    >
      <span className={cn("absolute top-0.5 h-3.5 w-3.5 rounded-full transition-all", checked ? "left-[18px] bg-signal" : "left-0.5 bg-mist-400")} />
    </button>
  );
}

export function Checkbox({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-center gap-2 text-left text-xs text-mist-300 hover:text-mist-100">
      <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded border transition-colors", checked ? "border-signal bg-signal/25 text-signal" : "border-line bg-ink-850")}>
        {checked ? <Icon name="check" className="h-3 w-3" strokeWidth={3} /> : null}
      </span>
      {label}
    </button>
  );
}

/* ------------------------------------------------------------------- tabs */

export function Tabs<T extends string>({ items, value, onChange, className }: { items: { value: T; label: string; icon?: IconName; badge?: number | string }[]; value: T; onChange: (value: T) => void; className?: string }) {
  return (
    <div className={cn("flex gap-1 overflow-x-auto border-b border-line-soft px-1", className)} role="tablist">
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "relative flex shrink-0 items-center gap-2 rounded-t-lg px-3.5 py-2.5 text-xs font-medium transition-colors",
              active ? "text-signal" : "text-mist-400 hover:text-mist-100",
            )}
          >
            {item.icon ? <Icon name={item.icon} className="h-3.5 w-3.5" /> : null}
            {item.label}
            {item.badge !== undefined ? <span className={cn("num rounded px-1.5 py-0.5 text-[10px]", active ? "bg-signal/15 text-signal" : "bg-white/6 text-mist-400")}>{item.badge}</span> : null}
            {active ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-signal" /> : null}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------- feedback */

export function EmptyState({ icon = "layers", title, description, action }: { icon?: IconName; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-xl border border-line bg-ink-850 text-mist-400">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <div>
        <p className="heading text-sm font-semibold text-mist-100">{title}</p>
        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-mist-400">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("relative overflow-hidden rounded-md bg-white/5", className)}><span className="absolute inset-y-0 w-1/3 animate-sweep bg-gradient-to-r from-transparent via-white/8 to-transparent" /></div>;
}

export function Alert({ tone = "sky", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <div className={cn("flex gap-3 rounded-lg border px-3.5 py-3 text-xs leading-relaxed", TONE_CLASS[tone])}>
      <Icon name={tone === "rose" || tone === "amber" ? "alert" : "spark"} className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">
        {title ? <p className="mb-0.5 font-semibold">{title}</p> : null}
        <div className="opacity-90">{children}</div>
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/80 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={cn("surface animate-rise max-h-[92vh] w-full overflow-y-auto", wide ? "sm:max-w-3xl" : "sm:max-w-lg")} onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line-soft px-5 py-3.5">
          <h3 className="heading text-sm font-semibold text-mist-50">{title}</h3>
          <button onClick={onClose} className="rounded-md p-1 text-mist-400 hover:bg-white/6 hover:text-white" aria-label="Close dialog">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3.5">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- toasts */

interface ToastItem {
  id: number;
  tone: Tone;
  message: string;
}

const ToastContext = createContext<{ push: (message: string, tone?: Tone) => void }>({ push: () => undefined });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, tone: Tone = "signal") => {
    const id = Date.now() + Math.random();
    setItems((current) => [...current, { id, tone, message }]);
    window.setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), 5200);
  }, []);

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className={cn("animate-rise pointer-events-auto flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs shadow-2xl backdrop-blur", TONE_CLASS[item.tone], "bg-ink-900/95")}>
            <Icon name={item.tone === "rose" || item.tone === "amber" ? "alert" : "check"} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-relaxed">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/* ------------------------------------------------------------------ misc */

export function KeyValue({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline justify-between gap-3 border-b border-line-soft/70 pb-1.5">
          <dt className="text-[11px] uppercase tracking-[0.12em] text-mist-500">{item.label}</dt>
          <dd className="num truncate text-right text-xs text-mist-100">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Explainer({ children, title = "What does this mean?" }: { children: ReactNode; title?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-line-soft bg-ink-850/50">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[11px] font-medium text-mist-300 hover:text-mist-50" aria-expanded={open}>
        <span className="flex items-center gap-1.5">
          <Icon name="brain" className="h-3.5 w-3.5 text-signal" /> {title}
        </span>
        <Icon name="arrow" className={cn("h-3.5 w-3.5 transition-transform", open ? "rotate-90" : "")} />
      </button>
      {open ? <div className="border-t border-line-soft px-3.5 py-2.5 text-[11px] leading-relaxed text-mist-400">{children}</div> : null}
    </div>
  );
}
