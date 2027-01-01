"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  cancelAuthenticatorSetup,
  confirmAuthenticatorSetup,
  renewBackupCodes,
  startAuthenticatorSetup,
  turnOffAuthenticator,
} from "@/actions/authenticator";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";

// Sign-in with an authenticator app (lib/authenticator.ts), on the account's
// security page. Off: set it up (password → scan → a code → backup codes).
// On: new backup codes, or turn it off (password and a code each time).

type Step =
  | { name: "idle" }
  | { name: "password" }
  | { name: "scan"; qr: string; secret: string }
  | { name: "codes"; codes: string[] }
  | { name: "turnOff" }
  | { name: "renew" };

export function AuthenticatorCard({ enabledOn, backupLeft, hasPassword }: { enabledOn: string | null; backupLeft: number; hasPassword: boolean }) {
  const t = useTranslations("account.authenticator");
  const tAccount = useTranslations("account");
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "idle" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const on = enabledOn != null;

  function go(next: Step) {
    setStep(next);
    setPassword("");
    setCode("");
    setError(null);
    setNotice(null);
  }

  function run<T extends { ok: boolean }>(action: () => Promise<T | { ok: false; error: string }>, done: (result: T) => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError((result as { error: string }).error);
      else done(result as T);
    });
  }

  const cancel = () => {
    if (step.name === "scan") void cancelAuthenticatorSetup();
    go({ name: "idle" });
  };

  return (
    <div className="max-w-xl rounded-xl border border-border-subtle bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-medium text-charcoal">{t("title")}</p>
          <p className="mt-1 text-sm text-charcoal/65">{hasPassword ? t("body") : t("bodyGoogle")}</p>
          {on && (
            <p className="mt-1 text-xs text-charcoal/55">
              {t("since", { date: enabledOn })} · {t("backupLeft", { count: backupLeft })}
            </p>
          )}
          {/* LOW_BACKUP_CODES in lib/authenticator-notices.ts (a server module, so the number is repeated here). */}
          {on && backupLeft <= 2 && (
            <p role="status" className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {t("lowWarning", { count: backupLeft })}
            </p>
          )}
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${on ? "bg-gold/15 text-gold-deep" : "bg-charcoal/5 text-charcoal/60"}`}>
          {on ? tAccount("twoFactor.on") : tAccount("twoFactor.off")}
        </span>
      </div>

      {hasPassword && step.name === "idle" && (
        <div className="mt-4 flex flex-wrap gap-2">
          {on ? (
            <>
              <Button type="button" size="sm" variant="outline" onClick={() => go({ name: "renew" })}>{t("renew")}</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => go({ name: "turnOff" })}>{t("turnOff")}</Button>
            </>
          ) : (
            <Button type="button" size="sm" variant="gold" onClick={() => go({ name: "password" })}>{t("setUp")}</Button>
          )}
        </div>
      )}

      {(step.name === "password" || step.name === "turnOff" || step.name === "renew") && (
        <form
          className="mt-4 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (step.name === "password") run(() => startAuthenticatorSetup(password), (r) => go({ name: "scan", qr: r.qr, secret: r.secret }));
            else if (step.name === "turnOff")
              run(() => turnOffAuthenticator(password, code), () => {
                go({ name: "idle" });
                setNotice(t("nowOff"));
                router.refresh();
              });
            else run(() => renewBackupCodes(password, code), (r) => go({ name: "codes", codes: r.backupCodes }));
          }}
        >
          <div>
            <Label htmlFor="authenticator-password">{tAccount("twoFactor.confirmLabel")}</Label>
            <Input id="authenticator-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {step.name !== "password" && (
            <div>
              <Label htmlFor="authenticator-code">{t("codeOrBackup")}</Label>
              <Input id="authenticator-code" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={12} className="font-mono" />
            </div>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant={step.name === "turnOff" ? "outline" : "gold"} disabled={pending}>
              {pending ? tAccount("twoFactor.saving") : step.name === "password" ? t("continue") : step.name === "turnOff" ? t("turnOff") : t("renew")}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={cancel}>{tAccount("cancel")}</Button>
          </div>
        </form>
      )}

      {step.name === "scan" && (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => confirmAuthenticatorSetup(code), (r) => go({ name: "codes", codes: r.backupCodes }));
          }}
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm text-charcoal/75">
            <li>{t("scan1")}</li>
            <li>{t("scan2")}</li>
          </ol>
          {/* A data: URL drawn on the server (actions/authenticator.ts), so next/image has nothing to optimise. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={step.qr} alt={t("qrAlt")} width={200} height={200} className="rounded-md border border-border-subtle bg-white p-2" />
          <div>
            <p className="text-xs text-charcoal/60">{t("manual")}</p>
            <p className="mt-1 select-all break-all font-mono text-sm text-charcoal">{step.secret}</p>
          </div>
          <div>
            <Label htmlFor="authenticator-setup-code">{t("enterCode")}</Label>
            <Input
              id="authenticator-setup-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              className="max-w-[12rem] text-center font-mono text-xl tracking-[0.4em]"
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="gold" disabled={pending}>{pending ? t("checking") : t("confirm")}</Button>
            <Button type="button" size="sm" variant="outline" onClick={cancel}>{tAccount("cancel")}</Button>
          </div>
        </form>
      )}

      {step.name === "codes" && (
        <div className="mt-4 space-y-3">
          <p className="text-sm font-medium text-charcoal">{t("codesTitle")}</p>
          <p className="text-sm text-charcoal/70">{t("codesBody")}</p>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-border-subtle bg-charcoal/[0.03] p-3 font-mono text-sm text-charcoal sm:max-w-xs">
            {step.codes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard?.writeText(step.codes.join("\n"));
                setNotice(t("copied"));
              }}
            >
              {t("copy")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="gold"
              onClick={() => {
                go({ name: "idle" });
                setNotice(t("nowOn"));
                router.refresh();
              }}
            >
              {t("saved")}
            </Button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-3 text-sm text-gold-deep">{notice}</p>}
    </div>
  );
}
