"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { TOAST_EVENT, type ToastInput } from "@/lib/admin-toast";
import { cn } from "@/lib/utils";

interface ShownToast extends ToastInput {
  id: number;
}

const MAX_SHOWN = 4;

/** Shows what toast() raises: bottom right on a computer, bottom centre on
 * a phone, newest last. Each one goes by itself, and stays while the
 * pointer is over it. */
export function AdminToaster() {
  const t = useTranslations("admin.toast");
  const [toasts, setToasts] = useState<ShownToast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((x) => x.id !== id)), []);

  useEffect(() => {
    function onToast(e: Event) {
      const detail = (e as CustomEvent<ToastInput>).detail;
      if (!detail?.message) return;
      const id = nextId.current++;
      setToasts((list) => [...list, { ...detail, id }].slice(-MAX_SHOWN));
    }
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end print:hidden"
    >
      {toasts.map((item) => (
        <ToastCard key={item.id} item={item} onDismiss={dismiss} closeLabel={t("close")} />
      ))}
    </div>
  );
}

function ToastCard({ item, onDismiss, closeLabel }: { item: ShownToast; onDismiss: (id: number) => void; closeLabel: string }) {
  const [hovered, setHovered] = useState(false);
  const [running, setRunning] = useState(false);
  const duration = item.duration ?? (item.action ? 8000 : 5000);

  useEffect(() => {
    if (hovered) return;
    const timer = setTimeout(() => onDismiss(item.id), duration);
    return () => clearTimeout(timer);
  }, [hovered, duration, item.id, onDismiss]);

  const tone = item.tone ?? "success";
  const Icon = tone === "error" ? XCircle : tone === "info" ? Info : CheckCircle2;

  async function runAction() {
    if (!item.action || running) return;
    setRunning(true);
    try {
      await item.action.run();
    } finally {
      onDismiss(item.id);
    }
  }

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="admin-toast pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl bg-night px-4 py-3 text-sm text-cream shadow-2xl ring-1 ring-white/10"
    >
      <Icon className={cn("h-4 w-4 shrink-0", tone === "error" ? "text-red-300" : tone === "info" ? "text-sapphire-soft" : "text-emerald-300")} aria-hidden />
      <p className="min-w-0 flex-1">{item.message}</p>
      {item.action && (
        <button
          type="button"
          onClick={runAction}
          disabled={running}
          className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold uppercase tracking-wide text-gold hover:bg-white/10 disabled:opacity-50"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        aria-label={closeLabel}
        className="shrink-0 rounded-full p-1 text-cream/60 hover:bg-white/10 hover:text-cream"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
