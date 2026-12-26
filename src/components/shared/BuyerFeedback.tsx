"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Mail, MessageCircle, ThumbsDown, ThumbsUp } from "lucide-react";
import { addBuyerCommentAction, respondToOfferAction, saveBuyerEmailAction, type FeedbackResult } from "@/actions/external-share";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { useBusyTransition } from "@/lib/hooks/useBusy";
import { cn } from "@/lib/utils";

export interface SharedComment {
  id: string;
  fromBuyer: boolean;
  body: string;
  /** ISO time. */
  at: string;
}

/** Runs one feedback action, keeping its error in the buyer's language. */
function useFeedback() {
  const t = useTranslations("sharedRequest.feedback");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useBusyTransition();
  function send(action: () => Promise<FeedbackResult>, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(t(`errors.${result.error}`));
          return;
        }
        onDone?.();
        router.refresh();
      } catch {
        setError(t("errors.generic"));
      }
    });
  }
  return { send, error, pending };
}

/** Thumbs up or down on one offer. Pressing the chosen one again takes it back. */
export function OfferReaction({ token, submissionId, response }: { token: string; submissionId: string; response: "INTERESTED" | "NOT_FOR_ME" | null }) {
  const t = useTranslations("sharedRequest.feedback");
  const { send, error, pending } = useFeedback();
  const [current, setCurrent] = useState(response);
  const choose = (value: "INTERESTED" | "NOT_FOR_ME") => {
    const next = current === value ? null : value;
    const before = current;
    setCurrent(next);
    send(() => respondToOfferAction(token, submissionId, next).then((r) => {
      if (!r.ok) setCurrent(before);
      return r;
    }));
  };
  return (
    <div className="mt-4">
      <div role="group" aria-label={t("reactionLabel")} className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={current === "INTERESTED"}
          disabled={pending}
          onClick={() => choose("INTERESTED")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm transition-colors disabled:opacity-60",
            current === "INTERESTED" ? "border-emerald-600 bg-emerald-600 text-white" : "border-border-subtle text-charcoal hover:border-emerald-600 hover:text-emerald-700",
          )}
        >
          <ThumbsUp size={15} aria-hidden /> {t("interested")}
        </button>
        <button
          type="button"
          aria-pressed={current === "NOT_FOR_ME"}
          disabled={pending}
          onClick={() => choose("NOT_FOR_ME")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm transition-colors disabled:opacity-60",
            current === "NOT_FOR_ME" ? "border-charcoal bg-charcoal text-cream" : "border-border-subtle text-charcoal hover:border-charcoal",
          )}
        >
          <ThumbsDown size={15} aria-hidden /> {t("notForMe")}
        </button>
        {current && <span className="text-xs text-charcoal/60">{t(current === "INTERESTED" ? "thanksInterested" : "thanksNotForMe")}</span>}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** The notes on an offer, or on the whole request, and a box to add one. */
export function CommentThread({ token, submissionId, comments, title }: { token: string; submissionId: string | null; comments: SharedComment[]; title?: string }) {
  const t = useTranslations("sharedRequest.feedback");
  const locale = useLocale();
  const { send, error, pending } = useFeedback();
  const [body, setBody] = useState("");
  const [open, setOpen] = useState(comments.length > 0 || submissionId === null);
  const when = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex items-center gap-1.5 text-sm text-gold-deep hover:underline">
        <MessageCircle size={15} aria-hidden /> {t("addComment")}
      </button>
    );
  }
  return (
    <div className="mt-4">
      {title && <h3 className="text-sm font-medium text-charcoal">{title}</h3>}
      {comments.length > 0 && (
        <ul className="mt-2 space-y-2">
          {comments.map((c) => (
            <li key={c.id} className={cn("max-w-[85%] rounded-xl px-3.5 py-2 text-sm", c.fromBuyer ? "ml-auto bg-gold/15 text-charcoal" : "bg-charcoal/5 text-charcoal")}>
              <p className="whitespace-pre-line [overflow-wrap:anywhere]">{c.body}</p>
              <p className="mt-1 text-[11px] text-charcoal/55">{`${c.fromBuyer ? t("you") : t("shop")} · ${when(c.at)}`}</p>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          send(() => addBuyerCommentAction(token, submissionId, body), () => setBody(""));
        }}
      >
        <Textarea
          aria-label={submissionId ? t("commentOnOffer") : t("commentOnRequest")}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={2000}
          rows={2}
          placeholder={submissionId ? t("offerPlaceholder") : t("requestPlaceholder")}
          className="min-h-0 flex-1"
        />
        <Button type="submit" variant="gold" size="sm" disabled={pending || !body.trim()}>{pending ? t("sending") : t("send")}</Button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** Where the buyer can leave an email to hear when the shop replies. */
export function BuyerEmailBox({ token, email }: { token: string; email: string | null }) {
  const t = useTranslations("sharedRequest.feedback");
  const { send, error, pending } = useFeedback();
  const [editing, setEditing] = useState(!email);
  const [value, setValue] = useState(email ?? "");
  return (
    <section className="mt-8 rounded-xl border border-border-subtle bg-surface p-5">
      <h2 className="flex items-center gap-2 font-serif text-xl text-charcoal"><Mail size={18} aria-hidden className="text-gold-deep" /> {t("emailTitle")}</h2>
      {editing ? (
        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            send(() => saveBuyerEmailAction(token, value), () => setEditing(!value.trim()));
          }}
        >
          <Input type="email" aria-label={t("emailLabel")} value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("emailPlaceholder")} autoComplete="email" className="flex-1" />
          <Button type="submit" variant="gold" size="sm" disabled={pending}>{pending ? t("sending") : t("emailSave")}</Button>
        </form>
      ) : (
        <p className="mt-2 text-sm text-charcoal/80">
          {t("emailSaved", { email: email ?? value })}{" "}
          <button type="button" onClick={() => setEditing(true)} className="text-gold-deep underline">{t("emailChange")}</button>{" "}
          <button type="button" disabled={pending} onClick={() => send(() => saveBuyerEmailAction(token, ""), () => { setValue(""); setEditing(true); })} className="text-charcoal/60 underline">{t("emailRemove")}</button>
        </p>
      )}
      <p className="mt-2 text-xs text-charcoal/60">{t("emailHint")}</p>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </section>
  );
}
