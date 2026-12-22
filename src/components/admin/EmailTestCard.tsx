"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { sendTestEmail, setSalesAlertLocale } from "@/actions/email-test";
import { Label, Select } from "@/components/ui/Field";
import { LANGUAGE_LABELS } from "@/lib/language-names";

/** The mail settings in use, a button that emails the admin a test, and
 * the language of the alerts to the sales inbox. */
export function EmailTestCard({ status, adminEmail, salesInbox, salesAlertLocale }: { status: string; adminEmail: string; salesInbox: string; salesAlertLocale: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [alertLocale, setAlertLocale] = useState(salesAlertLocale);
  const [savingLocale, startSavingLocale] = useTransition();
  const [localeResult, setLocaleResult] = useState<{ ok: boolean; text: string } | null>(null);

  function changeAlertLocale(next: string) {
    const previous = alertLocale;
    setAlertLocale(next);
    setLocaleResult(null);
    startSavingLocale(async () => {
      try {
        const res = await setSalesAlertLocale(next);
        if (!res.ok) throw new Error(res.error);
        setLocaleResult({ ok: true, text: "Saved." });
      } catch {
        setAlertLocale(previous);
        setLocaleResult({ ok: false, text: "Could not save the language. Please try again." });
      }
    });
  }

  function send() {
    setResult(null);
    startTransition(async () => {
      const res = await sendTestEmail();
      setResult(res.ok ? { ok: true, text: `Sent to ${adminEmail}. Check the inbox (and spam folder).` } : { ok: false, text: res.error });
    });
  }

  return (
    <div className="rounded-xl border border-border-subtle bg-surface p-5">
      <p className="text-sm text-charcoal/70">{status}</p>
      <Button type="button" variant="outline" size="sm" className="mt-4" onClick={send} disabled={pending}>
        {pending ? "Sending…" : "Send a test email to me"}
      </Button>
      {result && (
        <p role="status" className={`mt-3 text-sm ${result.ok ? "text-gold-deep" : "text-red-600"}`}>
          {result.text}
        </p>
      )}
      <div className="mt-6 border-t border-border-subtle pt-5">
        <Label htmlFor="sales-alert-locale">Sales inbox alert language</Label>
        <Select id="sales-alert-locale" value={alertLocale} disabled={savingLocale} onChange={(e) => changeAlertLocale(e.target.value)} className="max-w-xs">
          {Object.entries(LANGUAGE_LABELS).map(([code, { name }]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-charcoal/55">New order and request alerts to {salesInbox} are written in this language.</p>
        {localeResult && (
          <p role="status" className={`mt-2 text-sm ${localeResult.ok ? "text-gold-deep" : "text-red-600"}`}>
            {localeResult.text}
          </p>
        )}
      </div>
    </div>
  );
}
