"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { setTwoFactorEmail } from "@/actions/account";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";

/** Two-step sign-in by email, on the Change Password page. */
export function TwoFactorEmailCard({ enabled, hasPassword }: { enabled: boolean; hasPassword: boolean }) {
  const [on, setOn] = useState(enabled);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [pending, startTransition] = useTransition();
  const t = useTranslations("account");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function save() {
    startTransition(async () => {
      const res = await setTwoFactorEmail(!on, password);
      if (res.ok) {
        setOn(!on);
        setConfirming(false);
        setPassword("");
        setMessage({ ok: true, text: !on ? t("twoFactor.nowOn") : t("twoFactor.nowOff") });
      } else {
        setMessage({ ok: false, text: res.error });
      }
    });
  }

  return (
    <div className="max-w-xl rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-charcoal">{t("twoFactor.title")}</p>
          <p className="mt-1 text-sm text-charcoal/65">
            {hasPassword
              ? t("twoFactor.bodyPassword")
              : t("twoFactor.bodyGoogle")}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${on ? "bg-gold/15 text-gold-deep" : "bg-charcoal/5 text-charcoal/60"}`}>{on ? t("twoFactor.on") : t("twoFactor.off")}</span>
      </div>
      {hasPassword && !confirming && (
        <Button type="button" variant={on ? "outline" : "gold"} size="sm" className="mt-4" onClick={() => { setConfirming(true); setMessage(null); }}>
          {on ? t("twoFactor.turnOff") : t("twoFactor.turnOn")}
        </Button>
      )}
      {hasPassword && confirming && (
        <div className="mt-4 space-y-3">
          <div>
            <Label htmlFor="two-factor-password">{t("twoFactor.confirmLabel")}</Label>
            <Input id="two-factor-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant={on ? "outline" : "gold"} size="sm" onClick={save} disabled={pending || !password}>
              {pending ? t("twoFactor.saving") : on ? t("twoFactor.turnOff") : t("twoFactor.turnOn")}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => { setConfirming(false); setPassword(""); }}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
      {message && <p role="status" className={`mt-3 text-sm ${message.ok ? "text-gold-deep" : "text-red-700"}`}>{message.text}</p>}
    </div>
  );
}
