"use client";

import { useUiText } from "@/components/ui/useUiText";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, Info, XCircle, X } from "lucide-react";
import { TOAST_EVENT, type ToastInput } from "@/lib/admin-toast";
import { cn } from "@/lib/utils";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  action?: ToastInput["action"];
}

type ToastFn = (message: string, variant?: ToastVariant) => void;

const ToastContext = createContext<ToastFn | null>(null);

const AUTO_DISMISS_MS = 3500;
/** Long enough to reach for an Undo. */
const WITH_ACTION_MS = 8000;

/**
 * A minimal, auto-dismissing confirmation toast — same "replace a native,
 * unstyled browser primitive with a real dialog matching the site's own
 * design" reasoning as ConfirmProvider, just for "it worked" instead of
 * "are you sure?". Mounted once at the root (see app/layout.tsx) so any
 * component can call useToast() and fire a message with no local state of
 * its own to manage.
 *
 * Code outside React's tree (or wanting an action button such as Undo) can
 * raise one with toast() from lib/admin-toast.ts instead; it arrives here
 * as a window event, so there is only ever one stack of toasts on screen.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const t = useUiText();
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((item: Omit<ToastItem, "id">, duration?: number) => {
    const id = nextId.current++;
    setItems((prev) => [...prev, { ...item, id }].slice(-4));
    setTimeout(() => dismiss(id), duration ?? (item.action ? WITH_ACTION_MS : AUTO_DISMISS_MS));
  }, [dismiss]);

  const toast = useCallback<ToastFn>((message, variant = "success") => show({ message, variant }), [show]);

  useEffect(() => {
    function onToast(e: Event) {
      const detail = (e as CustomEvent<ToastInput>).detail;
      if (!detail?.message) return;
      show({ message: detail.message, variant: detail.tone ?? "success", action: detail.action }, detail.duration);
    }
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, [show]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-5 z-[200] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:items-end print:hidden">
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              "pointer-events-auto flex max-w-sm items-center gap-2 rounded-lg border px-4 py-3 text-sm shadow-lg transition-opacity",
              item.variant === "success" && "border-green-200 bg-green-50 text-green-900",
              item.variant === "error" && "border-red-200 bg-red-50 text-red-900",
              item.variant === "info" && "border-sapphire-soft/40 bg-sapphire-soft/10 text-charcoal",
            )}
          >
            {item.variant === "success" ? <CheckCircle2 size={16} className="shrink-0 text-green-600" /> : item.variant === "error" ? <XCircle size={16} className="shrink-0 text-red-600" /> : <Info size={16} className="shrink-0 text-sapphire" />}
            <span>{item.message}</span>
            {item.action && (
              <button
                type="button"
                onClick={async () => {
                  dismiss(item.id);
                  await item.action?.run();
                }}
                className="ml-1 shrink-0 rounded px-2 py-0.5 text-xs font-semibold uppercase tracking-wide underline decoration-current/40 underline-offset-2 hover:bg-black/5"
              >
                {item.action.label}
              </button>
            )}
            <button type="button" aria-label={t("dismiss")} onClick={() => dismiss(item.id)} className="ml-1 shrink-0 text-current/50 hover:text-current">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastFn {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

/** Same context, but returns null instead of throwing outside a
 * ToastProvider — for hooks like useAdminAction that call it internally
 * and should still work (just silently skip the toast) in an isolated
 * unit test that doesn't wrap every provider in the real app tree. */
export function useOptionalToast(): ToastFn | null {
  return useContext(ToastContext);
}
