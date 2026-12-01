"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ToastKind = "success" | "error" | "info";

type ToastItem = {
  id: number;
  kind: ToastKind;
  title: string;
  detail?: string;
};

type TradeToastApi = {
  success: (title: string, detail?: string) => void;
  error: (title: string, detail?: string) => void;
  info: (title: string, detail?: string) => void;
};

const TradeToastContext = createContext<TradeToastApi | null>(null);

let toastSeq = 0;

export function useTradeToast() {
  const ctx = useContext(TradeToastContext);
  if (!ctx) {
    throw new Error("useTradeToast must be used within TradeToastProvider");
  }
  return ctx;
}

function ToastCard({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const tone =
    item.kind === "success"
      ? {
          bar: "bg-[#30d158]",
          icon: "✓",
          iconBg: "bg-[#30d158]/15 text-[#30d158]",
        }
      : item.kind === "error"
        ? {
            bar: "bg-[#ff5c5c]",
            icon: "!",
            iconBg: "bg-[#ff5c5c]/15 text-[#ff5c5c]",
          }
        : {
            bar: "bg-[#8b8b8b]",
            icon: "i",
            iconBg: "bg-white/10 text-[#cfcfcf]",
          };

  return (
    <div
      role={item.kind === "error" ? "alert" : "status"}
      className="pointer-events-auto relative w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border border-white/10 bg-[#141414] shadow-[0_12px_40px_rgba(0,0,0,0.55)] animate-[toast-in_0.22s_ease-out]"
    >
      <span className={`absolute inset-y-0 left-0 w-[3px] ${tone.bar}`} aria-hidden />
      <div className="flex items-start gap-3 px-3.5 py-3 pl-4">
        <span
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold ${tone.iconBg}`}
          aria-hidden
        >
          {tone.icon}
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[13px] font-semibold leading-snug tracking-[-0.01em] text-white">
            {item.title}
          </p>
          {item.detail ? (
            <p className="mt-1 text-[12px] leading-[1.4] text-[#9a9a9a]">{item.detail}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center text-[#6e6e6e] transition-colors hover:text-white"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
    </div>
  );
}

export function TradeToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, title: string, detail?: string) => {
      const id = ++toastSeq;
      setToasts((list) => [...list.slice(-3), { id, kind, title, detail }]);
      window.setTimeout(() => dismiss(id), kind === "error" ? 6_500 : 4_200);
    },
    [dismiss],
  );

  const api = useMemo<TradeToastApi>(
    () => ({
      success: (title, detail) => push("success", title, detail),
      error: (title, detail) => push("error", title, detail),
      info: (title, detail) => push("info", title, detail),
    }),
    [push],
  );

  return (
    <TradeToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[120] flex flex-col items-center gap-2 px-3 sm:items-end sm:px-4">
        {toasts.map((item) => (
          <ToastCard key={item.id} item={item} onDismiss={dismiss} />
        ))}
      </div>
    </TradeToastContext.Provider>
  );
}
