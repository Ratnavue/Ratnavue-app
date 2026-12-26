"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import { addStaffCommentAction, deleteExternalCommentAction } from "@/actions/external-buyers";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Field";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { cn } from "@/lib/utils";

export interface AdminComment {
  id: string;
  fromBuyer: boolean;
  authorName: string | null;
  body: string;
  /** ISO time. */
  at: string;
}

/** What the buyer said about an offer on the shared page. */
export function BuyerResponseBadge({ response, at }: { response: "INTERESTED" | "NOT_FOR_ME" | null; at: string | null }) {
  const t = useTranslations("externalBuyers.feedback");
  const locale = useLocale();
  if (!response) return null;
  const when = at ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(new Date(at)) : null;
  const interested = response === "INTERESTED";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs", interested ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-charcoal/15 bg-charcoal/5 text-charcoal/75")}>
      {interested ? <ThumbsUp size={12} aria-hidden /> : <ThumbsDown size={12} aria-hidden />}
      {interested ? t("interested") : t("notForMe")}
      {when && <span className="opacity-70">· {when}</span>}
    </span>
  );
}

/** The notes with the buyer on an offer or the request, with a reply box. */
export function AdminCommentThread({ requestId, submissionId, comments, compact = false }: { requestId: string; submissionId: string | null; comments: AdminComment[]; compact?: boolean }) {
  const t = useTranslations("externalBuyers.feedback");
  const locale = useLocale();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [body, setBody] = useState("");
  const [open, setOpen] = useState(!compact || comments.length > 0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  const when = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" }).format(new Date(iso));

  function reply() {
    setError(null);
    startTransition(async () => {
      const result = await addStaffCommentAction(requestId, submissionId, body);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setBody("");
      toast(result.emailed > 0 ? t("sentEmailed", { count: result.emailed }) : t("sent"));
      router.refresh();
    });
  }

  async function remove(id: string) {
    if (!(await confirm(t("deleteConfirm"), { confirmLabel: t("delete"), cancelLabel: t("cancel"), danger: true }))) return;
    startTransition(async () => {
      const result = await deleteExternalCommentAction(id);
      if (!result.ok) setError(result.error);
      router.refresh();
    });
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="mt-3 text-xs text-gold-deep underline">{t("writeToBuyer")}</button>;
  }
  return (
    <div className="mt-4 rounded-lg border border-border-subtle/70 bg-ivory-soft/50 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/60">{t("conversation")}</p>
      {comments.length === 0 && <p className="mt-2 text-xs text-charcoal/60">{t("none")}</p>}
      <ul className="mt-2 space-y-2">
        {comments.map((c) => (
          <li key={c.id} className={cn("group relative max-w-[85%] rounded-xl px-3 py-2 text-sm", c.fromBuyer ? "bg-surface text-charcoal ring-1 ring-border-subtle" : "ml-auto bg-gold/15 text-charcoal")}>
            <p className="whitespace-pre-line pr-5 [overflow-wrap:anywhere]">{c.body}</p>
            <p className="mt-1 text-[11px] text-charcoal/55">{`${c.fromBuyer ? t("buyer") : (c.authorName ?? t("shop"))} · ${when(c.at)}`}</p>
            <button type="button" onClick={() => remove(c.id)} aria-label={t("delete")} className="absolute right-1.5 top-1.5 rounded p-0.5 text-charcoal/40 opacity-0 hover:text-red-700 focus:opacity-100 group-hover:opacity-100">
              <X size={12} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          reply();
        }}
      >
        <Textarea aria-label={t("replyLabel")} value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={2} placeholder={t("replyPlaceholder")} className="min-h-0 flex-1" />
        <Button type="submit" variant="gold" size="sm" disabled={pending || !body.trim()}>{t("send")}</Button>
      </form>
      <p className="mt-1.5 text-[11px] text-charcoal/55">{t("replyHint")}</p>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
