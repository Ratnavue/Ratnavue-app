"use client";

import { useState, useTransition } from "react";
import { setTwoFactorEmail } from "@/actions/account";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";

/** Two-step sign-in by email, on the Change Password page. */
export function TwoFactorEmailCard({ enabled, hasPassword }: { enabled: boolean; hasPassword: boolean }) {
  const [on, setOn] = useState(enabled);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save() {
    startTransition(async () => {
      const res = await setTwoFactorEmail(!on, password);
      if (res.ok) {
        setOn(!on);
        setConfirming(false);
        setPassword("");
        setMessage({ ok: true, text: !on ? "Two-step sign-in is on." : "Two-step sign-in is off." });
      } else {
        setMessage({ ok: false, text: res.error });
      }
    });
  }

  return (
    <div className="max-w-xl rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-charcoal">Two-step sign-in by email</p>
          <p className="mt-1 text-sm text-charcoal/65">
            {hasPassword
              ? "After your password, we'll email you a 6-digit code to finish signing in. Someone who learns your password still can't get in."
              : "You sign in with Google, which has its own two-step sign-in."}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${on ? "bg-gold/15 text-gold-deep" : "bg-charcoal/5 text-charcoal/60"}`}>{on ? "On" : "Off"}</span>
      </div>
      {hasPassword && !confirming && (
        <Button type="button" variant={on ? "outline" : "gold"} size="sm" className="mt-4" onClick={() => { setConfirming(true); setMessage(null); }}>
          {on ? "Turn off" : "Turn on"}
        </Button>
      )}
      {hasPassword && confirming && (
        <div className="mt-4 space-y-3">
          <div>
            <Label htmlFor="two-factor-password">Your password, to confirm</Label>
            <Input id="two-factor-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant={on ? "outline" : "gold"} size="sm" onClick={save} disabled={pending || !password}>
              {pending ? "Saving…" : on ? "Turn off" : "Turn on"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => { setConfirming(false); setPassword(""); }}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {message && <p role="status" className={`mt-3 text-sm ${message.ok ? "text-gold-deep" : "text-red-700"}`}>{message.text}</p>}
    </div>
  );
}
