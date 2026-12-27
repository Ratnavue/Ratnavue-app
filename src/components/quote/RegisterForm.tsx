"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/MarketLink";
import { registerCustomer, authenticateWithCredentials } from "@/actions/auth";
import type { ActionResult } from "@/actions/auth";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/Field";
import { cn } from "@/lib/utils";
import { useBusy } from "@/lib/hooks/useBusy";

const initialState: ActionResult = { ok: false, error: "" };

export function RegisterForm({ callbackUrl }: { callbackUrl: string }) {
  const [customerType, setCustomerType] = useState<"RETAIL" | "WHOLESALE">("RETAIL");
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [state, formAction, pending] = useActionState(async (_prev: ActionResult, formData: FormData) => {
    const result = await registerCustomer(formData);
    if (!result.ok) return result;
    // authenticateWithCredentials redirects on success, so this only
    // returns when sign-in itself fails right after registration.
    return authenticateWithCredentials(formData);
  }, initialState);
  useBusy(pending);
  const t = useTranslations("auth");

  return (
    <div className="space-y-6">
      <form action={formAction} className="space-y-5">
        <input type="hidden" name="callbackUrl" value={callbackUrl} />

        <div>
          <Label>{t("register.accountType")}</Label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["RETAIL", "WHOLESALE"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setCustomerType(type)}
                className={cn(
                  "rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                  customerType === type ? "border-gold bg-gold/10 text-charcoal" : "border-border-subtle text-charcoal/60 hover:border-charcoal/30",
                )}
              >
                {type === "RETAIL" ? t("register.retail") : t("register.wholesale")}
              </button>
            ))}
          </div>
          <input type="hidden" name="customerType" value={customerType} />
          {customerType === "WHOLESALE" && (
            <p className="mt-1.5 text-xs text-charcoal/65">
              {t("register.wholesaleNote")}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="name">{t("register.fullName")}</Label>
          <Input id="name" name="name" required autoComplete="name" />
        </div>
        <div>
          <Label htmlFor="email">{t("email")}</Label>
          <Input id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div>
          <Label htmlFor="phone">{t("register.phone")}</Label>
          <Input id="phone" name="phone" autoComplete="tel" />
        </div>
        <div>
          <Label htmlFor="dateOfBirth">{t("register.dob")}</Label>
          <Input id="dateOfBirth" name="dateOfBirth" type="date" autoComplete="bday" />
          <p className="mt-1 text-xs text-charcoal/65">{t("register.dobHint")}</p>
        </div>

        {customerType === "WHOLESALE" && (
          <>
            <div>
              <Label htmlFor="businessName">{t("register.businessName")}</Label>
              <Input id="businessName" name="businessName" required autoComplete="organization" />
            </div>
            <div>
              <Label htmlFor="businessRegNo">{t("register.businessRegNo")}</Label>
              <Input id="businessRegNo" name="businessRegNo" required />
            </div>
          </>
        )}

        <div>
          <Label htmlFor="password">{t("password")}</Label>
          <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
        </div>

        <label className="flex items-start gap-2 text-sm text-charcoal/75">
          <input
            type="checkbox"
            name="agreedToTerms"
            value="true"
            checked={agreedToTerms}
            onChange={(e) => setAgreedToTerms(e.target.checked)}
            required
            className="mt-0.5 accent-gold"
          />
          <span>
            {t.rich("register.agree", {
              link: (chunks) => (
                <Link href="/terms" target="_blank" className="text-gold-deep underline hover:text-charcoal">
                  {chunks}
                </Link>
              ),
            })}
          </span>
        </label>

        {!state.ok && state.error && <p className="text-sm text-red-700">{state.error}</p>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending || !agreedToTerms}>
          {pending ? t("register.creating") : t("register.submit")}
        </Button>
      </form>

      <p className="text-center text-sm text-charcoal/60">
        {t.rich("register.haveAccount", {
          link: (chunks) => (
            <Link href="/account/login" className="underline hover:text-charcoal">
              {chunks}
            </Link>
          ),
        })}
      </p>
    </div>
  );
}
