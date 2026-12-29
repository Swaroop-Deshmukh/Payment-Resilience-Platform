"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastKind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

const ToastContext = createContext<{
  toast: (message: string, kind?: ToastKind) => void;
}>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, kind: ToastKind = "info") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems((prev) => [...prev, { id, kind, message }]);
    window.setTimeout(() => {
      setItems((prev) => prev.filter((item) => item.id !== id));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100%-3rem)] pointer-events-none">
        {items.map((item) => {
          const Icon =
            item.kind === "success"
              ? CheckCircle2
              : item.kind === "error"
              ? AlertCircle
              : Info;
          const tone =
            item.kind === "success"
              ? "bg-emerald-950 text-emerald-50 border-emerald-800"
              : item.kind === "error"
              ? "bg-rose-950 text-rose-50 border-rose-800"
              : "bg-slate-900 text-slate-50 border-slate-700";
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 rounded-xl border shadow-lg text-sm ${tone}`}
            >
              <Icon className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="flex-1 leading-snug">{item.message}</span>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                className="opacity-70 hover:opacity-100"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  let cls = "bg-slate-100 text-slate-700 border-slate-200";
  if (
    s === "COMPLETED" ||
    s === "ACTIVE" ||
    s === "UP" ||
    s === "BALANCED" ||
    s === "SUCCESS" ||
    s === "PUBLISHED" ||
    s === "REPLAYED" ||
    s === "ADMIN"
  ) {
    cls = s === "ADMIN"
      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
      : "bg-emerald-50 text-emerald-700 border-emerald-200";
  } else if (
    s === "FAILED" ||
    s === "DOWN" ||
    s === "MISMATCH_DETECTED" ||
    s === "DEAD_LETTER" ||
    s === "UNAVAILABLE"
  ) {
    cls = "bg-rose-50 text-rose-700 border-rose-200";
  } else if (
    s === "PENDING" ||
    s === "PROCESSING" ||
    s === "DEGRADED" ||
    s === "RETRYING" ||
    s === "REQUEUED"
  ) {
    cls = "bg-amber-50 text-amber-700 border-amber-200";
  } else if (s === "USER") {
    cls = "bg-sky-50 text-sky-700 border-sky-200";
  }
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${cls}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {s.replaceAll("_", " ")}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  icon,
  tone = "default",
  onClick,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "danger" | "warning" | "navy";
  onClick?: () => void;
}) {
  const toneCls =
    tone === "navy"
      ? "bg-slate-900 text-white border-slate-800"
      : tone === "danger"
      ? "bg-rose-50/60 border-rose-200 text-slate-900"
      : tone === "warning"
      ? "bg-amber-50/60 border-amber-200 text-slate-900"
      : tone === "success"
      ? "bg-emerald-50/50 border-emerald-200 text-slate-900"
      : "bg-white border-slate-200 text-slate-900";

  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`text-left w-full rounded-xl border p-4 transition-all ${toneCls} ${
        onClick ? "hover:shadow-md cursor-pointer" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          className={`text-[11px] font-semibold uppercase tracking-wider ${
            tone === "navy" ? "text-slate-300" : "text-slate-500"
          }`}
        >
          {label}
        </div>
        {icon && (
          <div className={tone === "navy" ? "text-slate-300" : "text-slate-400"}>{icon}</div>
        )}
      </div>
      <div className="text-2xl font-bold tracking-tight mt-2 tabular-nums">{value}</div>
      {subtext && (
        <div
          className={`text-xs mt-1 ${
            tone === "navy" ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {subtext}
        </div>
      )}
    </Wrapper>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-6">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
        {icon}
      </div>
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <p className="text-xs text-slate-500 mt-1 max-w-xs">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/70">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 truncate">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            aria-label="Close panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
