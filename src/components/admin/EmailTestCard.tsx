"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { sendTestEmail } from "@/actions/email-test";

/** The mail settings in use and a button that emails the admin a test. */
export function EmailTestCard({ status, adminEmail }: { status: string; adminEmail: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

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
    </div>
  );
}
