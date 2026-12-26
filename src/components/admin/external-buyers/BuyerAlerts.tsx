"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, BellRing } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FieldError, Textarea } from "@/components/ui/Field";
import { useToast } from "@/components/providers/ToastProvider";
import { saveBuyerAlertEmailsAction, sendBuyerAlertTestAction } from "@/actions/external-buyers";

/**
 * Who hears at once when a buyer comments or taps Interested / Not for me on
 * a shared page: a list of addresses, or the sales inbox when it's empty.
 * Admins only. Says plainly when this server can't send email at all.
 */
export function BuyerAlerts({ emails: saved, salesInbox, emailReady }: { emails: string[]; salesInbox: string; emailReady: boolean }) {
  const t = useTranslations("externalBuyers.alerts");
  const toast = useToast();
  const [emails, setEmails] = useState(saved);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(saved.join("\n"));
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [testing, startTesting] = useTransition();
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);

  function save() {
    setError(null);
    startSaving(async () => {
      const result = await saveBuyerAlertEmailsAction(text);
      if (!result.ok) return setError(result.error);
      setEmails(result.emails);
      setText(result.emails.join("\n"));
      setEditing(false);
      toast(t("saved"));
    });
  }

  function sendTest() {
    setTest(null);
    startTesting(async () => {
      const result = await sendBuyerAlertTestAction();
      setTest(result.ok ? { ok: true, text: t("testSent", { list: result.sentTo.join(", ") }) } : { ok: false, text: t("testFailed", { error: result.error }) });
    });
  }

  return (
    <section className="mt-6 rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-gold/10 text-gold-deep">
            <BellRing size={17} />
          </span>
          <div className="min-w-0">
            <h2 className="font-medium text-charcoal">{t("title")}</h2>
            <p className="mt-0.5 text-sm text-charcoal/65">{t("intro")}</p>
            {!editing && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {emails.length ? (
                  emails.map((e) => <li key={e} className="rounded-full bg-ivory-soft px-2.5 py-0.5 text-xs text-charcoal/80">{e}</li>)
                ) : (
                  <li className="rounded-full bg-ivory-soft px-2.5 py-0.5 text-xs text-charcoal/80">{t("fallback", { email: salesInbox })}</li>
                )}
              </ul>
            )}
          </div>
        </div>
        {!editing && (
          <div className="flex shrink-0 gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>{t("edit")}</Button>
            <Button type="button" size="sm" variant="ghost" onClick={sendTest} disabled={testing || !emailReady}>{testing ? t("testing") : t("test")}</Button>
          </div>
        )}
      </div>

      {editing && (
        <div className="mt-4">
          <Textarea aria-label={t("title")} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("placeholder")} className="min-h-20" />
          <p className="mt-1 text-xs text-charcoal/60">{t("hint", { email: salesInbox })}</p>
          <FieldError>{error ?? undefined}</FieldError>
          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setText(emails.join("\n")); setError(null); }}>{t("cancel")}</Button>
            <Button type="button" size="sm" variant="gold" onClick={save} disabled={saving}>{saving ? t("saving") : t("save")}</Button>
          </div>
        </div>
      )}

      {!emailReady && (
        <p className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" /> {t("notReady")}
        </p>
      )}
      {test && <p role="status" className={`mt-3 text-sm ${test.ok ? "text-emerald-700" : "text-red-700"}`}>{test.text}</p>}
    </section>
  );
}
