"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { cn } from "@/lib/utils";
import { useBusyTransition } from "@/lib/hooks/useBusy";

type Result = { ok: true; message?: string; redirectTo?: string } | { ok: false; error: string };

/**
 * A small server-action form for the export screens: shows the error or a
 * short confirmation, clears itself on success and refreshes the page.
 * The fields are its children.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  className,
  reset = true,
}: {
  action: (formData: FormData) => Promise<Result>;
  children: React.ReactNode;
  submitLabel: string;
  className?: string;
  reset?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();

  return (
    <form
      ref={formRef}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        setError(null);
        setNotice(null);
        startTransition(async () => {
          const result = await action(formData);
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setNotice("message" in result && result.message ? result.message : "Saved.");
          if (reset) formRef.current?.reset();
          router.refresh();
        });
      }}
    >
      {children}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" variant="gold" disabled={pending}>{pending ? "Saving..." : submitLabel}</Button>
        {notice && <span className="text-xs text-emerald-800">{notice}</span>}
      </div>
      <FieldError className="mt-2">{error ?? undefined}</FieldError>
    </form>
  );
}

/** A row action (confirm, delete) with an optional confirm dialog — a plain onClick, never inside a form action. */
export function RowAction({
  action,
  label,
  confirmText,
  danger = false,
}: {
  action: () => Promise<Result>;
  label: string;
  confirmText?: string;
  danger?: boolean;
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, startTransition] = useBusyTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending}
        onClick={async () => {
          if (confirmText && !(await confirm(confirmText, { confirmLabel: label, danger }))) return;
          startTransition(async () => {
            const result = await action();
            if (!result.ok) setError(result.error);
            else router.refresh();
          });
        }}
        className={cn("text-xs underline", danger ? "text-red-700" : "text-gold-deep hover:text-charcoal")}
      >
        {pending ? "…" : label}
      </button>
      {error && <span className="text-[11px] text-red-700">{error}</span>}
    </span>
  );
}

/** "Fetch now" for one data source. */
export function RunJobButton({ action }: { action: () => Promise<Result> }) {
  const router = useRouter();
  const [pending, startTransition] = useBusyTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setMessage(null);
            const result = await action();
            setMessage(result.ok ? { ok: true, text: "message" in result && result.message ? result.message : "Done." } : { ok: false, text: result.error });
            router.refresh();
          })
        }
      >
        <RefreshCw size={14} className={pending ? "animate-spin" : undefined} aria-hidden /> {pending ? "Fetching..." : "Fetch now"}
      </Button>
      {message && <span className={cn("text-[11px]", message.ok ? "text-emerald-800" : "text-red-700")}>{message.text}</span>}
    </span>
  );
}
