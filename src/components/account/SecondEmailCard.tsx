"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cancelSecondaryEmail, confirmSecondaryEmail, removeSecondaryEmail, startSecondaryEmail } from "@/actions/account";
import type { ActionResult } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";

/** A second address for copies of account emails, on the Email Preferences
 * page. It only takes effect once confirmed with a code sent to it. */
export function SecondEmailCard({ current, pending }: { current: string | null; pending: string | null }) {
  const t = useTranslations("account.secondEmail");
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function run(action: () => Promise<ActionResult>, success?: string, after?: () => void) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        setMessage({ ok: false, text: result.error });
        return;
      }
      after?.();
      if (success) setMessage({ ok: true, text: success });
      router.refresh();
    });
  }

  const withEmail = (value: string) => {
    const fd = new FormData();
    fd.set("email", value);
    return fd;
  };

  const showForm = !pending && (!current || editing);

  return (
    <div className="max-w-xl rounded-xl border border-border-subtle bg-surface p-5">
      <p className="font-medium text-charcoal">{t("title")}</p>
      <p className="mt-1 text-sm text-charcoal/65">{t("body")}</p>

      {current && !pending && !editing && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="text-sm text-charcoal">{t("current", { email: current })}</p>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setEditing(true)}>
            {t("change")}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(removeSecondaryEmail, t("removed"))}>
            {t("remove")}
          </Button>
        </div>
      )}

      {showForm && (
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => startSecondaryEmail(withEmail(email)), undefined, () => {
              setEditing(false);
              setEmail("");
            });
          }}
        >
          <div className="min-w-56 flex-1">
            <Label htmlFor="second-email">{t("label")}</Label>
            <Input id="second-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" variant="gold" size="sm" disabled={busy || !email.trim()}>
            {busy ? t("sending") : t("send")}
          </Button>
          {editing && (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
              {t("cancel")}
            </Button>
          )}
        </form>
      )}

      {pending && (
        <div className="mt-4 space-y-3">
          <p className="text-sm text-charcoal">{t("sentTo", { email: pending })}</p>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData();
              fd.set("code", code);
              run(() => confirmSecondaryEmail(fd), t("confirmed"), () => setCode(""));
            }}
          >
            <div>
              <Label htmlFor="second-email-code">{t("code")}</Label>
              <Input
                id="second-email-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-40 text-center font-mono tracking-[0.3em]"
              />
            </div>
            <Button type="submit" variant="gold" size="sm" disabled={busy || code.replace(/\D/g, "").length !== 6}>
              {busy ? t("confirming") : t("confirm")}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(cancelSecondaryEmail)}>
              {t("cancel")}
            </Button>
          </form>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => startSecondaryEmail(withEmail(pending)), t("resent"))}
            className="text-sm font-medium text-gold-deep underline-offset-4 hover:underline disabled:opacity-60"
          >
            {t("resend")}
          </button>
        </div>
      )}

      {message && <p role="status" className={`mt-3 text-sm ${message.ok ? "text-gold-deep" : "text-red-700"}`}>{message.text}</p>}
    </div>
  );
}
